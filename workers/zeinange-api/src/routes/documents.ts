import { Hono } from "hono";
import type { AppEnv, AuthContext } from "../env";
import { bookingScope, clientScope, invoiceScope, requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { badRequest, conflict, forbidden, notFound, nowIso, pagination, serviceUnavailable } from "../lib/http";
import { newId, newReference } from "../lib/ids";

const router = new Hono<AppEnv>();

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const OWNER_TYPES = new Set(["client", "beneficiary", "worker", "booking", "invoice", "agency"]);

function sanitizeFileName(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120) || "document"
  );
}

/** Contrôle d'accès serveur sur le propriétaire du document. */
async function assertOwnerAccess(
  c: Parameters<typeof requirePermission>[0],
  auth: AuthContext,
  ownerType: string,
  ownerId: string,
): Promise<void> {
  const check = async (sql: string, params: unknown[]) => {
    const row = await c.env.DB.prepare(sql).bind(...params).first();
    if (!row) throw forbidden("Vous n'avez pas accès à ces documents.");
  };

  switch (ownerType) {
    case "client": {
      const scope = clientScope(auth, "c");
      await check(`SELECT c.id FROM clients c WHERE c.id = ? AND ${scope.clause}`, [ownerId, ...scope.params]);
      return;
    }
    case "beneficiary": {
      const scope = clientScope(auth, "c");
      await check(
        `SELECT b.id FROM beneficiaries b JOIN clients c ON c.id = b.client_id WHERE b.id = ? AND ${scope.clause}`,
        [ownerId, ...scope.params],
      );
      return;
    }
    case "worker": {
      if (auth.user.id !== ownerId && !auth.permissions.has("workers.read")) {
        throw forbidden("Vous n'avez pas accès à ces documents.");
      }
      await check("SELECT id FROM users WHERE id = ? AND worker_kind IS NOT NULL", [ownerId]);
      return;
    }
    case "booking": {
      const scope = bookingScope(auth, "b");
      await check(`SELECT b.id FROM bookings b WHERE b.id = ? AND ${scope.clause}`, [ownerId, ...scope.params]);
      return;
    }
    case "invoice": {
      const scope = invoiceScope(auth, "inv");
      await check(`SELECT inv.id FROM invoices inv WHERE inv.id = ? AND ${scope.clause}`, [ownerId, ...scope.params]);
      return;
    }
    case "agency": {
      if (!auth.permissions.has("agencies.read")) throw forbidden("Accès refusé.");
      if (auth.user.data_scope === "all") {
        await check("SELECT id FROM agencies WHERE id = ?", [ownerId]);
      } else {
        await check("SELECT id FROM agencies WHERE id = ? AND id = ?", [ownerId, auth.user.agency_id]);
      }
      return;
    }
    default:
      throw badRequest("Type de propriétaire inconnu.");
  }
}

router.post("/documents", async (c) => {
  const auth = requirePermission(c, "documents.write");
  if (!c.env.DOCUMENTS) throw serviceUnavailable("Le stockage de documents n'est pas configuré.");

  const form = await c.req.formData().catch(() => null);
  if (!form) throw badRequest("Requête multipart invalide.");

  const ownerType = String(form.get("owner_type") ?? "");
  const ownerId = String(form.get("owner_id") ?? "");
  const visibility = String(form.get("visibility") ?? "internal");
  // workers-types déclare FormData.get() en string | null : le cast reflète le runtime réel.
  const file = form.get("file") as unknown as File | null;

  if (!OWNER_TYPES.has(ownerType)) throw badRequest("Type de propriétaire invalide.");
  if (!ownerId) throw badRequest("Identifiant du propriétaire manquant.");
  if (!["internal", "client", "worker"].includes(visibility)) throw badRequest("Visibilité invalide.");
  if (!file || typeof file.name !== "string") throw badRequest("Fichier manquant.");

  const maxBytes = Number.parseInt(c.env.MAX_UPLOAD_BYTES ?? "10485760", 10) || 10_485_760;
  if (file.size > maxBytes) throw conflict(`Fichier trop volumineux (maximum ${Math.round(maxBytes / 1024 / 1024)} Mo).`);
  if (!ALLOWED_TYPES.has(file.type)) throw conflict("Format non autorisé (PDF, JPEG, PNG ou WebP uniquement).");

  await assertOwnerAccess(c, auth, ownerType, ownerId);

  const id = newId("doc");
  const reference = newReference("document");
  const fileName = sanitizeFileName(file.name);
  const storageKey = `${ownerType}/${ownerId}/${id}-${fileName}`;

  await c.env.DOCUMENTS.put(storageKey, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type, contentDisposition: "attachment" },
    customMetadata: {
      documentId: id,
      ownerType,
      ownerId,
      uploadedBy: auth.user.id,
    },
  });

  await c.env.DB.prepare(
    `INSERT INTO documents (id, reference, owner_type, owner_id, storage_key, file_name, content_type, size_bytes,
       visibility, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, reference, ownerType, ownerId, storageKey, fileName, file.type, file.size, visibility, auth.user.id, nowIso())
    .run();

  await audit(c, {
    action: "document.uploaded",
    entityType: "document",
    entityId: id,
    metadata: { owner_type: ownerType, owner_id: ownerId, size: file.size, visibility },
  });

  return c.json({ id, reference, file_name: fileName, size_bytes: file.size }, 201);
});

router.get("/documents", async (c) => {
  const auth = requirePermission(c, "documents.read");
  const ownerType = c.req.query("owner_type");
  const ownerId = c.req.query("owner_id");
  if (!ownerType || !ownerId) throw badRequest("owner_type et owner_id sont requis.");
  if (!OWNER_TYPES.has(ownerType)) throw badRequest("Type de propriétaire invalide.");
  await assertOwnerAccess(c, auth, ownerType, ownerId);

  const { page, pageSize, offset } = pagination(new URL(c.req.url), 50);
  const visibilityClause =
    auth.user.data_scope === "all" || auth.user.data_scope === "agency"
      ? "1 = 1"
      : `d.visibility IN ('client','worker') AND (d.visibility <> 'worker' OR d.owner_type = 'worker' AND d.owner_id = ? OR d.visibility = 'client')`;

  const rows = await c.env.DB.prepare(
    `SELECT d.id, d.reference, d.file_name, d.content_type, d.size_bytes, d.visibility, d.created_at,
            u.full_name AS uploaded_by_name
       FROM documents d JOIN users u ON u.id = d.uploaded_by
      WHERE d.owner_type = ? AND d.owner_id = ? AND d.deleted_at IS NULL AND ${visibilityClause}
      ORDER BY d.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(
      ownerType,
      ownerId,
      ...(auth.user.data_scope === "all" || auth.user.data_scope === "agency" ? [] : [auth.user.id]),
      pageSize,
      offset,
    )
    .all<Record<string, unknown>>();

  return c.json({ items: rows.results ?? [], page, pageSize });
});

router.get("/documents/:id/download", async (c) => {
  const auth = requirePermission(c, "documents.read");
  if (!c.env.DOCUMENTS) throw serviceUnavailable("Le stockage de documents n'est pas configuré.");

  const doc = await c.env.DB.prepare(
    "SELECT * FROM documents WHERE id = ? AND deleted_at IS NULL",
  )
    .bind(c.req.param("id"))
    .first<Record<string, unknown>>();
  if (!doc) throw notFound("Document introuvable.");

  await assertOwnerAccess(c, auth, String(doc.owner_type), String(doc.owner_id));

  if (doc.visibility === "internal" && !["all", "agency"].includes(auth.user.data_scope)) {
    if (!auth.permissions.has("documents.write")) throw forbidden("Document interne.");
  }

  const object = await c.env.DOCUMENTS.get(String(doc.storage_key));
  if (!object) throw notFound("Fichier introuvable dans le stockage.");

  await audit(c, {
    action: "document.downloaded",
    entityType: "document",
    entityId: String(doc.id),
  });

  return new Response(object.body, {
    headers: {
      "Content-Type": String(doc.content_type),
      "Content-Disposition": `attachment; filename="${String(doc.file_name)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

router.delete("/documents/:id", async (c) => {
  const auth = requirePermission(c, "documents.write");
  if (!c.env.DOCUMENTS) throw serviceUnavailable("Le stockage de documents n'est pas configuré.");

  const doc = await c.env.DB.prepare("SELECT * FROM documents WHERE id = ? AND deleted_at IS NULL")
    .bind(c.req.param("id"))
    .first<Record<string, unknown>>();
  if (!doc) throw notFound("Document introuvable.");
  await assertOwnerAccess(c, auth, String(doc.owner_type), String(doc.owner_id));

  await c.env.DOCUMENTS.delete(String(doc.storage_key));
  await c.env.DB.prepare("UPDATE documents SET deleted_at = ? WHERE id = ?")
    .bind(nowIso(), String(doc.id))
    .run();

  await audit(c, {
    action: "document.deleted",
    entityType: "document",
    entityId: String(doc.id),
    metadata: { owner_type: doc.owner_type, owner_id: doc.owner_id },
  });
  return c.json({ ok: true });
});

export default router;
