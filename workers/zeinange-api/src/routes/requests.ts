import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, AuthContext } from "../env";
import { clientIdForUser, clientScope, requestScope, requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { badRequest, conflict, forbidden, notFound, nowIso, pagination } from "../lib/http";
import { newId, newReference } from "../lib/ids";
import { notifyClientUser, notifyPermission } from "../lib/notify";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

const TRANSITIONS: Record<string, string[]> = {
  submitted: ["under_review", "rejected", "cancelled"],
  under_review: ["quoted", "accepted", "rejected", "cancelled"],
  quoted: ["accepted", "rejected", "cancelled"],
  accepted: ["converted", "cancelled"],
  converted: [],
  rejected: [],
  cancelled: [],
};

router.get("/requests", async (c) => {
  const auth = requirePermission(c, "requests.read");
  const scope = requestScope(auth, "r");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const status = c.req.query("status") ?? null;
  const search = c.req.query("q") ? `%${c.req.query("q")}%` : null;

  const where = `${scope.clause} AND (? IS NULL OR r.status = ?)
    AND (? IS NULL OR r.reference LIKE ? OR c.full_name LIKE ? OR r.contact_name LIKE ?)`;

  const rows = await c.env.DB.prepare(
    `SELECT r.id, r.reference, r.status, r.source, r.contact_name, r.contact_phone, r.preferred_start_at,
            r.frequency, r.created_at, r.updated_at, s.name AS service_name, s.slug AS service_slug,
            c.full_name AS client_name, l.name AS locality_name, a.name AS agency_name,
            COALESCE(b.full_name, r.beneficiary_name) AS beneficiary_name
       FROM service_requests r
       JOIN services s ON s.id = r.service_id
       LEFT JOIN clients c ON c.id = r.client_id
       LEFT JOIN beneficiaries b ON b.id = r.beneficiary_id
       LEFT JOIN localities l ON l.id = r.locality_id
       LEFT JOIN agencies a ON a.id = r.agency_id
      WHERE ${where}
      ORDER BY r.created_at DESC
      LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, status, status, search, search, search, search, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM service_requests r LEFT JOIN clients c ON c.id = r.client_id WHERE ${where}`,
  )
    .bind(...scope.params, status, status, search, search, search, search)
    .first<{ n: number }>();

  return c.json({ items: rows.results ?? [], page, pageSize, total: total?.n ?? 0 });
});

async function loadRequest(
  c: Parameters<typeof requirePermission>[0],
  auth: AuthContext,
  id: string,
) {
  const scope = requestScope(auth, "r");
  const row = await c.env.DB.prepare(
    `SELECT r.*, s.name AS service_name, s.slug AS service_slug, s.price_mode,
            c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
            c.user_id AS client_user_id, l.name AS locality_name, a.name AS agency_name,
            COALESCE(b.full_name, r.beneficiary_name) AS beneficiary_name
       FROM service_requests r
       JOIN services s ON s.id = r.service_id
       LEFT JOIN clients c ON c.id = r.client_id
       LEFT JOIN beneficiaries b ON b.id = r.beneficiary_id
       LEFT JOIN localities l ON l.id = r.locality_id
       LEFT JOIN agencies a ON a.id = r.agency_id
      WHERE r.id = ? AND ${scope.clause}`,
  )
    .bind(id, ...scope.params)
    .first<Record<string, unknown>>();
  if (!row) throw notFound("Demande introuvable.");
  return row;
}

router.get("/requests/:id", async (c) => {
  const auth = requirePermission(c, "requests.read");
  const request = await loadRequest(c, auth, c.req.param("id"));
  const quotes = await c.env.DB.prepare(
    `SELECT id, reference, status, total, currency, valid_until, created_at
       FROM quotes WHERE service_request_id = ? ORDER BY created_at DESC`,
  )
    .bind(request.id as string)
    .all<Record<string, unknown>>();
  return c.json({ request, quotes: quotes.results ?? [] });
});

const createSchema = z.object({
  service_id: z.string().trim().min(1),
  client_id: z.string().trim().optional(),
  beneficiary_id: z.string().trim().optional(),
  beneficiary_name: z.string().trim().max(120).optional(),
  contact_name: z.string().trim().min(2).max(120).optional(),
  contact_phone: z.string().trim().min(6).max(30).optional(),
  contact_email: z.union([z.string().trim().email(), z.literal("")]).optional(),
  locality_id: z.string().trim().optional(),
  address_line: z.string().trim().max(300).optional(),
  access_notes: z.string().trim().max(1000).optional(),
  preferred_start_at: z.string().trim().optional(),
  frequency: z.string().trim().max(60).optional(),
  duration_minutes: z.coerce.number().int().min(0).max(1440).optional(),
  details: z.string().trim().max(2000).optional(),
  source: z.enum(["web", "phone", "walk_in", "whatsapp", "admin"]).optional(),
});

router.post("/requests", async (c) => {
  const auth = requirePermission(c, "requests.write");
  const input = await parseBody(c, createSchema);
  const selfService = auth.user.data_scope === "self";

  let clientId: string | null = null;
  let profile: { full_name: string | null; phone: string | null; email: string | null } | null = null;

  if (selfService) {
    // Le propriétaire de la demande est déterminé par la session, jamais par le navigateur.
    clientId = await clientIdForUser(c.env, auth.user.id);
    if (!clientId) throw forbidden("Aucun dossier client n'est rattaché à votre compte.");
    if (input.client_id && input.client_id !== clientId) {
      throw forbidden("Le dossier client indiqué ne correspond pas à votre compte.");
    }
    profile = await c.env.DB.prepare("SELECT full_name, phone, email FROM clients WHERE id = ?")
      .bind(clientId)
      .first<{ full_name: string | null; phone: string | null; email: string | null }>();
  } else {
    clientId = input.client_id ?? null;
  }

  const contactName = input.contact_name ?? profile?.full_name ?? auth.user.full_name;
  const contactPhone = input.contact_phone ?? profile?.phone ?? auth.user.phone ?? "";
  if (!contactName || !contactPhone) {
    throw badRequest("Un nom et un téléphone de contact sont nécessaires pour traiter la demande.");
  }

  const service = await c.env.DB.prepare("SELECT id, status FROM services WHERE id = ?")
    .bind(input.service_id)
    .first<{ id: string; status: string }>();
  if (!service) throw notFound("Prestation introuvable.");
  if (service.status !== "active") throw conflict("Cette prestation n'est pas ouverte à la commande.");

  let beneficiaryId: string | null = null;
  if (input.beneficiary_id) {
    const beneficiary = await c.env.DB.prepare(
      "SELECT id FROM beneficiaries WHERE id = ? AND client_id = ?",
    )
      .bind(input.beneficiary_id, clientId)
      .first<{ id: string }>();
    if (!beneficiary) throw notFound("Ce proche n'est pas rattaché à votre dossier.");
    beneficiaryId = beneficiary.id;
  }

  const id = newId("req");
  const reference = newReference("request");
  await c.env.DB.prepare(
    `INSERT INTO service_requests (id, reference, client_id, beneficiary_id, beneficiary_name, service_id, agency_id,
       requested_by_user_id, contact_name, contact_phone, contact_email, locality_id, address_line, access_notes,
       preferred_start_at, frequency, duration_minutes, details, source, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`,
  )
    .bind(
      id,
      reference,
      clientId,
      beneficiaryId,
      beneficiaryId ? null : (input.beneficiary_name ?? null),
      service.id,
      selfService ? null : auth.user.agency_id,
      auth.user.id,
      contactName,
      contactPhone,
      input.contact_email || profile?.email || null,
      input.locality_id ?? null,
      input.address_line ?? null,
      input.access_notes ?? null,
      input.preferred_start_at || null,
      input.frequency ?? null,
      input.duration_minutes ?? null,
      input.details ?? null,
      input.source ?? (selfService ? "web" : "admin"),
      nowIso(),
      nowIso(),
    )
    .run();

  await notifyPermission(
    c.env,
    "requests.review",
    {
      type: "request.created",
      title: "Nouvelle demande enregistrée",
      body: `Demande ${reference} — ${contactName}`,
      data: { request_id: id, reference },
    },
    auth.user.data_scope === "all" ? null : auth.user.agency_id,
  );

  if (clientId) {
    await notifyClientUser(c.env, clientId, {
      type: "request.received",
      title: "Demande reçue",
      body: `Votre demande ${reference} a été enregistrée. Un conseiller l'examine et vous contactera.`,
      data: { request_id: id, reference },
    });
  }

  await audit(c, {
    action: "request.created",
    entityType: "service_request",
    entityId: id,
    metadata: { reference, source: input.source ?? (selfService ? "web" : "admin") },
  });

  return c.json({ id, reference }, 201);
});

const statusSchema = z.object({
  status: z.enum(["under_review", "quoted", "accepted", "converted", "rejected", "cancelled"]),
  reason: z.string().trim().max(500).optional(),
});

router.patch("/requests/:id/status", async (c) => {
  const auth = requirePermission(c, "requests.review");
  const id = c.req.param("id");
  const input = await parseBody(c, statusSchema);
  const request = await loadRequest(c, auth, id);
  const current = String(request.status);

  if (!(TRANSITIONS[current] ?? []).includes(input.status)) {
    throw conflict(`Transition non autorisée : ${current} → ${input.status}.`);
  }
  if (input.status === "rejected" && !input.reason) {
    throw conflict("Un motif est obligatoire pour refuser une demande.");
  }

  await c.env.DB.prepare(
    `UPDATE service_requests SET status = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
      WHERE id = ?`,
  )
    .bind(input.status, input.reason ?? null, auth.user.id, nowIso(), nowIso(), id)
    .run();

  if (request.client_id) {
    await notifyClientUser(c.env, String(request.client_id), {
      type: "request.status_changed",
      title: "Votre demande a été mise à jour",
      body: `Demande ${request.reference} : ${input.status}.`,
      data: { request_id: id, status: input.status },
    });
  }
  await audit(c, {
    action: "request.status_changed",
    entityType: "service_request",
    entityId: id,
    metadata: { from: current, to: input.status, reason: input.reason ?? null },
  });
  return c.json({ ok: true, status: input.status });
});

const convertSchema = z.object({
  scheduled_start_at: z.string().trim().min(4),
  scheduled_end_at: z.string().trim().optional(),
  price_amount: z.coerce.number().int().min(0).optional(),
  recurrence: z.string().trim().max(60).optional(),
  address_line: z.string().trim().max(300).optional(),
  access_notes: z.string().trim().max(1000).optional(),
  security_notes: z.string().trim().max(1000).optional(),
  agency_id: z.string().trim().optional(),
});

const qualifySchema = z.object({
  client_id: z.string().trim().min(1).optional(),
  full_name: z.string().trim().min(2).max(120).optional(),
  email: z.union([z.string().trim().email(), z.literal("")]).optional(),
});

/** Rattache la demande à un dossier client, en le créant au besoin depuis les coordonnées du demandeur. */
router.post("/requests/:id/qualify", async (c) => {
  const auth = requirePermission(c, "requests.review");
  const input = await parseBody(c, qualifySchema);
  const request = await loadRequest(c, auth, c.req.param("id"));

  if (request.client_id) throw conflict("Cette demande est déjà rattachée à un dossier client.");

  let clientId = input.client_id ?? null;
  if (clientId) {
    const scope = clientScope(auth, "c");
    const existing = await c.env.DB.prepare(
      `SELECT c.id FROM clients c WHERE c.id = ? AND ${scope.clause}`,
    )
      .bind(clientId, ...scope.params)
      .first<{ id: string }>();
    if (!existing) throw notFound("Client introuvable dans votre périmètre.");
  } else {
    clientId = newId("cli");
    const reference = newReference("client");
    await c.env.DB.prepare(
      `INSERT INTO clients (id, reference, agency_id, full_name, phone, email, address_line, locality_id,
         notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        clientId,
        reference,
        (request.agency_id as string | null) ?? auth.user.agency_id,
        input.full_name ?? String(request.contact_name),
        (request.contact_phone as string | null) ?? null,
        input.email || (request.contact_email as string | null) || null,
        (request.address_line as string | null) ?? null,
        (request.locality_id as string | null) ?? null,
        "Dossier créé depuis la demande " + String(request.reference),
        auth.user.id,
        nowIso(),
        nowIso(),
      )
      .run();
  }

  await c.env.DB.prepare("UPDATE service_requests SET client_id = ?, updated_at = ? WHERE id = ?")
    .bind(clientId, nowIso(), request.id as string)
    .run();

  await audit(c, {
    action: "request.qualified",
    entityType: "service_request",
    entityId: String(request.id),
    metadata: { client_id: clientId },
  });

  return c.json({ client_id: clientId }, 201);
});

router.post("/requests/:id/convert", async (c) => {
  const auth = requirePermission(c, "bookings.write");
  const id = c.req.param("id");
  const input = await parseBody(c, convertSchema);
  const request = await loadRequest(c, auth, id);

  if (!["under_review", "quoted", "accepted"].includes(String(request.status))) {
    throw conflict("Cette demande ne peut pas être convertie en réservation dans son état actuel.");
  }
  if (!request.client_id) throw conflict("La demande doit être rattachée à un dossier client.");

  const bookingId = newId("bok");
  const reference = newReference("booking");
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO bookings (id, reference, client_id, beneficiary_id, service_id, agency_id, service_request_id,
         status, scheduled_start_at, scheduled_end_at, recurrence, price_amount, currency, address_line, locality_id,
         access_notes, security_notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, 'XOF', ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      bookingId,
      reference,
      String(request.client_id),
      (request.beneficiary_id as string | null) ?? null,
      String(request.service_id),
      input.agency_id ?? (request.agency_id as string | null) ?? auth.user.agency_id,
      id,
      input.scheduled_start_at,
      input.scheduled_end_at ?? null,
      input.recurrence ?? null,
      input.price_amount ?? null,
      input.address_line ?? (request.address_line as string | null) ?? null,
      (request.locality_id as string | null) ?? null,
      input.access_notes ?? (request.access_notes as string | null) ?? null,
      input.security_notes ?? null,
      auth.user.id,
      nowIso(),
      nowIso(),
    ),
    c.env.DB.prepare("UPDATE service_requests SET status = 'converted', updated_at = ? WHERE id = ?").bind(
      nowIso(),
      id,
    ),
  ]);

  await notifyClientUser(c.env, String(request.client_id), {
    type: "booking.created",
    title: "Votre réservation est créée",
    body: `Réservation ${reference} enregistrée. Confirmation à venir.`,
    data: { booking_id: bookingId, reference },
  });
  await audit(c, {
    action: "request.converted",
    entityType: "service_request",
    entityId: id,
    metadata: { booking_id: bookingId, reference },
  });

  return c.json({ booking_id: bookingId, reference }, 201);
});

export default router;
