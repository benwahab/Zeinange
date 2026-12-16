import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, AuthContext } from "../env";
import { clientIdForUser, clientScope, requireAuth, requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { conflict, forbidden, notFound, nowIso, pagination } from "../lib/http";
import { checkPasswordStrength, generateTemporaryPassword, hashPassword } from "../lib/crypto";
import { newId, newReference } from "../lib/ids";
import { applyUpdate } from "../lib/update";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

// ------------------------------------------------------------------ clients

router.get("/clients", async (c) => {
  const auth = requirePermission(c, "clients.read");
  const scope = clientScope(auth, "c");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const search = c.req.query("q") ? `%${c.req.query("q")}%` : null;
  const where = `${scope.clause} AND (? IS NULL OR c.full_name LIKE ? OR c.phone LIKE ? OR c.reference LIKE ?)`;

  const rows = await c.env.DB.prepare(
    `SELECT c.id, c.reference, c.kind, c.full_name, c.phone, c.email, c.status, c.created_at,
            l.name AS locality_name, a.name AS agency_name,
            (SELECT COUNT(*) FROM beneficiaries b WHERE b.client_id = c.id) AS beneficiaries_count,
            (SELECT COUNT(*) FROM bookings bk WHERE bk.client_id = c.id) AS bookings_count
       FROM clients c
       LEFT JOIN localities l ON l.id = c.locality_id
       LEFT JOIN agencies a ON a.id = c.agency_id
      WHERE ${where}
      ORDER BY c.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, search, search, search, search, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM clients c WHERE ${where}`)
    .bind(...scope.params, search, search, search, search)
    .first<{ n: number }>();

  return c.json({ items: rows.results ?? [], page, pageSize, total: total?.n ?? 0 });
});

const clientSchema = z.object({
  kind: z.enum(["individual", "organisation"]).optional(),
  full_name: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(6).max(30).optional(),
  email: z.union([z.string().trim().email(), z.literal("")]).optional(),
  address_line: z.string().trim().max(300).optional(),
  locality_id: z.string().trim().optional(),
  notes: z.string().trim().max(2000).optional(),
  agency_id: z.string().trim().optional(),
});

router.post("/clients", async (c) => {
  const auth = requirePermission(c, "clients.write");
  const input = await parseBody(c, clientSchema);
  const id = newId("cli");
  const reference = newReference("client");

  await c.env.DB.prepare(
    `INSERT INTO clients (id, reference, agency_id, kind, full_name, phone, email, address_line, locality_id,
       notes, status, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
  )
    .bind(
      id,
      reference,
      input.agency_id ?? auth.user.agency_id,
      input.kind ?? "individual",
      input.full_name,
      input.phone ?? null,
      input.email || null,
      input.address_line ?? null,
      input.locality_id ?? null,
      input.notes ?? null,
      auth.user.id,
      nowIso(),
      nowIso(),
    )
    .run();

  await audit(c, { action: "client.created", entityType: "client", entityId: id, metadata: { reference } });
  return c.json({ id, reference }, 201);
});

router.get("/clients/:id", async (c) => {
  const auth = requirePermission(c, "clients.read");
  const scope = clientScope(auth, "c");
  const client = await c.env.DB.prepare(
    `SELECT c.*, l.name AS locality_name, a.name AS agency_name
       FROM clients c
       LEFT JOIN localities l ON l.id = c.locality_id
       LEFT JOIN agencies a ON a.id = c.agency_id
      WHERE c.id = ? AND ${scope.clause}`,
  )
    .bind(c.req.param("id"), ...scope.params)
    .first<Record<string, unknown>>();
  if (!client) throw notFound("Client introuvable.");

  const beneficiaries = await c.env.DB.prepare(
    "SELECT id, reference, full_name, relationship, status FROM beneficiaries WHERE client_id = ? ORDER BY full_name",
  )
    .bind(client.id as string)
    .all<Record<string, unknown>>();

  const bookings = await c.env.DB.prepare(
    `SELECT b.id, b.reference, b.status, b.scheduled_start_at, s.name AS service_name
       FROM bookings b JOIN services s ON s.id = b.service_id
      WHERE b.client_id = ? ORDER BY b.scheduled_start_at DESC LIMIT 20`,
  )
    .bind(client.id as string)
    .all<Record<string, unknown>>();

  return c.json({ client, beneficiaries: beneficiaries.results ?? [], bookings: bookings.results ?? [] });
});

router.patch("/clients/:id", async (c) => {
  const auth = requirePermission(c, "clients.write");
  const input = await parseBody(
    c,
    clientSchema.partial().extend({ status: z.enum(["active", "inactive"]).optional() }),
  );
  const scope = clientScope(auth, "c");
  const exists = await c.env.DB.prepare(`SELECT c.id FROM clients c WHERE c.id = ? AND ${scope.clause}`)
    .bind(c.req.param("id"), ...scope.params)
    .first();
  if (!exists) throw notFound("Client introuvable.");

  const updated = await applyUpdate(c.env, "clients", c.req.param("id"), {
    kind: input.kind,
    full_name: input.full_name,
    phone: input.phone,
    email: input.email || undefined,
    address_line: input.address_line,
    locality_id: input.locality_id,
    notes: input.notes,
    agency_id: input.agency_id,
    status: input.status,
  });
  if (!updated) throw notFound("Client introuvable.");

  await audit(c, { action: "client.updated", entityType: "client", entityId: c.req.param("id") });
  return c.json({ ok: true });
});

const portalSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200).optional(),
});

/** Crée (ou rattache) un accès portail pour le client : un seul compte par dossier. */
router.post("/clients/:id/portal", async (c) => {
  const auth = requirePermission(c, "clients.write");
  const input = await parseBody(c, portalSchema);
  const scope = clientScope(auth, "c");
  const id = c.req.param("id");

  const client = await c.env.DB.prepare(
    `SELECT c.id, c.full_name, c.phone, c.user_id FROM clients c WHERE c.id = ? AND ${scope.clause}`,
  )
    .bind(id, ...scope.params)
    .first<{ id: string; full_name: string; phone: string | null; user_id: string | null }>();
  if (!client) throw notFound("Client introuvable.");
  if (client.user_id) throw conflict("Ce client dispose déjà d'un accès au portail.");

  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(input.email)
    .first();
  if (existing) throw conflict("Un compte utilise déjà cette adresse e-mail.");

  const role = await c.env.DB.prepare("SELECT id FROM roles WHERE code = 'client'")
    .first<{ id: string }>();
  if (!role) throw notFound("Rôle client introuvable.");

  const temporaryPassword = input.password ?? generateTemporaryPassword();
  const strength = checkPasswordStrength(temporaryPassword);
  if (!strength.ok) throw conflict(strength.reason ?? "Mot de passe trop faible.");

  const userId = newId("usr");
  const timestamp = nowIso();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id, email, phone, password_hash, full_name, role_id, status, must_change_password,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', 1, ?, ?)`,
    ).bind(
      userId,
      input.email,
      client.phone,
      await hashPassword(temporaryPassword, c.env.AUTH_PEPPER ?? ""),
      client.full_name,
      role.id,
      timestamp,
      timestamp,
    ),
    c.env.DB.prepare("UPDATE clients SET user_id = ?, updated_at = ? WHERE id = ?").bind(userId, timestamp, id),
  ]);

  await audit(c, {
    action: "client.portal_created",
    entityType: "client",
    entityId: id,
    metadata: { user_id: userId },
  });

  return c.json(
    { user_id: userId, email: input.email, temporary_password: temporaryPassword, must_change_password: true },
    201,
  );
});

// ------------------------------------------------------------------ bénéficiaires

function canSeeSensitive(auth: AuthContext): boolean {
  return auth.permissions.has("beneficiaries.sensitive");
}

const sensitiveColumns = (auth: AuthContext) =>
  canSeeSensitive(auth) ? "b.health_notes, b.address_line," : "NULL AS health_notes, NULL AS address_line,";

router.get("/beneficiaries", async (c) => {
  const auth = requirePermission(c, "beneficiaries.read");
  const scope = clientScope(auth, "c");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const clientId = c.req.query("client_id") ?? null;
  const sensitive = canSeeSensitive(auth);

  const rows = await c.env.DB.prepare(
    `SELECT b.id, b.reference, b.client_id, b.full_name, b.birth_date, b.gender, b.relationship,
            b.care_level, b.status, b.created_at, c.full_name AS client_name,
            ${sensitiveColumns(auth)} l.name AS locality_name
       FROM beneficiaries b
       JOIN clients c ON c.id = b.client_id
       LEFT JOIN localities l ON l.id = b.locality_id
      WHERE ${scope.clause} AND (? IS NULL OR b.client_id = ?)
      ORDER BY b.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, clientId, clientId, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM beneficiaries b JOIN clients c ON c.id = b.client_id
      WHERE ${scope.clause} AND (? IS NULL OR b.client_id = ?)`,
  )
    .bind(...scope.params, clientId, clientId)
    .first<{ n: number }>();

  return c.json({
    items: rows.results ?? [],
    page,
    pageSize,
    total: total?.n ?? 0,
    sensitive_fields: sensitive,
  });
});

const beneficiarySchema = z.object({
  client_id: z.string().trim().min(1),
  full_name: z.string().trim().min(2).max(160),
  birth_date: z.string().trim().max(20).optional(),
  gender: z.enum(["F", "M", "autre"]).optional(),
  relationship: z.string().trim().max(80).optional(),
  care_level: z.string().trim().max(80).optional(),
  health_notes: z.string().trim().max(2000).optional(),
  address_line: z.string().trim().max(300).optional(),
  locality_id: z.string().trim().optional(),
});

router.post("/beneficiaries", async (c) => {
  const auth = requirePermission(c, "beneficiaries.write");
  const input = await parseBody(c, beneficiarySchema);
  const scope = clientScope(auth, "c");

  const client = await c.env.DB.prepare(`SELECT c.id FROM clients c WHERE c.id = ? AND ${scope.clause}`)
    .bind(input.client_id, ...scope.params)
    .first();
  if (!client) throw forbidden("Ce dossier client n'est pas dans votre périmètre.");

  const id = newId("ben");
  const reference = newReference("beneficiary");
  await c.env.DB.prepare(
    `INSERT INTO beneficiaries (id, reference, client_id, full_name, birth_date, gender, relationship,
       care_level, health_notes, address_line, locality_id, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
  )
    .bind(
      id,
      reference,
      input.client_id,
      input.full_name,
      input.birth_date ?? null,
      input.gender ?? null,
      input.relationship ?? null,
      input.care_level ?? null,
      input.health_notes ?? null,
      input.address_line ?? null,
      input.locality_id ?? null,
      nowIso(),
      nowIso(),
    )
    .run();

  await audit(c, {
    action: "beneficiary.created",
    entityType: "beneficiary",
    entityId: id,
    metadata: { reference, client_id: input.client_id },
  });
  return c.json({ id, reference }, 201);
});

router.get("/beneficiaries/:id", async (c) => {
  const auth = requirePermission(c, "beneficiaries.read");
  const scope = clientScope(auth, "c");
  const row = await c.env.DB.prepare(
    `SELECT b.id, b.reference, b.client_id, b.full_name, b.birth_date, b.gender, b.relationship,
            b.care_level, b.status, b.created_at, c.full_name AS client_name,
            ${sensitiveColumns(auth)} l.name AS locality_name
       FROM beneficiaries b JOIN clients c ON c.id = b.client_id
       LEFT JOIN localities l ON l.id = b.locality_id
      WHERE b.id = ? AND ${scope.clause}`,
  )
    .bind(c.req.param("id"), ...scope.params)
    .first<Record<string, unknown>>();
  if (!row) throw notFound("Bénéficiaire introuvable.");
  return c.json({ beneficiary: row, sensitive_fields: canSeeSensitive(auth) });
});

router.patch("/beneficiaries/:id", async (c) => {
  const auth = requirePermission(c, "beneficiaries.write");
  const input = await parseBody(
    c,
    beneficiarySchema.partial().extend({ status: z.enum(["active", "inactive"]).optional() }),
  );
  const scope = clientScope(auth, "c");

  const exists = await c.env.DB.prepare(
    `SELECT b.id FROM beneficiaries b JOIN clients c ON c.id = b.client_id
      WHERE b.id = ? AND ${scope.clause}`,
  )
    .bind(c.req.param("id"), ...scope.params)
    .first();
  if (!exists) throw notFound("Bénéficiaire introuvable.");
  if (input.health_notes && !canSeeSensitive(auth)) {
    throw forbidden("Permission requise pour modifier les informations de santé : beneficiaries.sensitive.");
  }

  const updated = await applyUpdate(c.env, "beneficiaries", c.req.param("id"), {
    full_name: input.full_name,
    birth_date: input.birth_date,
    gender: input.gender,
    relationship: input.relationship,
    care_level: input.care_level,
    health_notes: input.health_notes,
    address_line: input.address_line,
    locality_id: input.locality_id,
    status: input.status,
  });
  if (!updated) throw notFound("Bénéficiaire introuvable.");

  await audit(c, {
    action: "beneficiary.updated",
    entityType: "beneficiary",
    entityId: c.req.param("id"),
    metadata: { health_notes_modified: !!input.health_notes },
  });
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ réclamations

router.get("/complaints", async (c) => {
  const auth = requirePermission(c, "complaints.read");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const status = c.req.query("status") ?? null;

  let clause = "1 = 1";
  const params: unknown[] = [];
  if (auth.user.data_scope === "agency") {
    clause = "cl.client_id IN (SELECT id FROM clients WHERE agency_id = ?)";
    params.push(auth.user.agency_id);
  } else if (auth.user.data_scope === "self") {
    clause = "cl.client_id IN (SELECT id FROM clients WHERE user_id = ?)";
    params.push(auth.user.id);
  } else if (auth.user.data_scope === "own") {
    clause = "0 = 1";
  }

  const rows = await c.env.DB.prepare(
    `SELECT cp.id, cp.reference, cp.subject, cp.status, cp.created_at, cp.resolved_at,
            cl.full_name AS client_name, b.reference AS booking_reference
       FROM complaints cp
       JOIN clients cl ON cl.id = cp.client_id
       LEFT JOIN bookings b ON b.id = cp.booking_id
      WHERE ${clause} AND (? IS NULL OR cp.status = ?)
      ORDER BY cp.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, status, status, pageSize, offset)
    .all<Record<string, unknown>>();

  return c.json({ items: rows.results ?? [], page, pageSize });
});

router.post("/complaints", async (c) => {
  const auth = requirePermission(c, "complaints.write");
  const input = await parseBody(
    c,
    z.object({
      client_id: z.string().trim().optional(),
      booking_id: z.string().trim().optional(),
      subject: z.string().trim().min(3).max(160),
      description: z.string().trim().min(5).max(2000),
    }),
  );

  let clientId = input.client_id ?? null;
  if (auth.user.data_scope === "self") {
    clientId = await clientIdForUser(c.env, auth.user.id);
    if (!clientId) throw conflict("Aucun dossier client n'est rattaché à votre compte.");
  }
  if (!clientId) throw conflict("Le dossier client est obligatoire.");

  const id = newId("cmp");
  const reference = newReference("complaint");
  await c.env.DB.prepare(
    `INSERT INTO complaints (id, reference, client_id, booking_id, subject, description, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
  )
    .bind(id, reference, clientId, input.booking_id ?? null, input.subject, input.description, nowIso(), nowIso())
    .run();

  await audit(c, { action: "complaint.created", entityType: "complaint", entityId: id, metadata: { reference } });
  return c.json({ id, reference }, 201);
});

router.patch("/complaints/:id", async (c) => {
  const auth = requirePermission(c, "complaints.write");
  const input = await parseBody(
    c,
    z.object({
      status: z.enum(["open", "in_review", "resolved", "closed"]),
      resolution: z.string().trim().max(1000).optional(),
    }),
  );
  const updated = await applyUpdate(c.env, "complaints", c.req.param("id"), {
    status: input.status,
    resolution: input.resolution,
    handled_by: auth.user.id,
  });
  if (!updated) throw notFound("Réclamation introuvable.");

  await audit(c, {
    action: "complaint.status_changed",
    entityType: "complaint",
    entityId: c.req.param("id"),
    metadata: { status: input.status },
  });
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ évaluations

router.post("/bookings/:id/evaluation", async (c) => {
  const auth = requireAuth(c);
  const input = await parseBody(
    c,
    z.object({
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().trim().max(1000).optional(),
    }),
  );

  const clientId = await clientIdForUser(c.env, auth.user.id);
  if (!clientId) throw forbidden("Seul un client peut évaluer une prestation.");

  const booking = await c.env.DB.prepare(
    "SELECT id, status FROM bookings WHERE id = ? AND client_id = ?",
  )
    .bind(c.req.param("id"), clientId)
    .first<{ id: string; status: string }>();
  if (!booking) throw notFound("Réservation introuvable.");
  if (booking.status !== "completed") throw conflict("Seule une prestation terminée peut être évaluée.");

  const existing = await c.env.DB.prepare("SELECT id FROM evaluations WHERE booking_id = ?")
    .bind(booking.id)
    .first();
  if (existing) throw conflict("Cette prestation a déjà été évaluée.");

  const worker = await c.env.DB.prepare(
    "SELECT worker_user_id FROM assignments WHERE booking_id = ? AND status = 'completed' LIMIT 1",
  )
    .bind(booking.id)
    .first<{ worker_user_id: string }>();

  await c.env.DB.prepare(
    `INSERT INTO evaluations (id, booking_id, client_id, worker_user_id, rating, comment, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      newId("evl"),
      booking.id,
      clientId,
      worker?.worker_user_id ?? null,
      input.rating,
      input.comment ?? null,
      nowIso(),
    )
    .run();

  await audit(c, {
    action: "evaluation.created",
    entityType: "booking",
    entityId: booking.id,
    metadata: { rating: input.rating },
  });
  return c.json({ ok: true }, 201);
});

export default router;
