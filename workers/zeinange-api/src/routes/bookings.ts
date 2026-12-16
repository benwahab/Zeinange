import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, AuthContext } from "../env";
import { bookingScope, requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { conflict, notFound, nowIso, pagination } from "../lib/http";
import { newId, newReference } from "../lib/ids";
import { notifyClientUser } from "../lib/notify";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

const TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["assigned", "in_progress", "cancelled"],
  assigned: ["confirmed", "in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  no_show: [],
};

router.get("/bookings", async (c) => {
  const auth = requirePermission(c, "bookings.read");
  const scope = bookingScope(auth, "b");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const status = c.req.query("status") ?? null;
  const search = c.req.query("q") ? `%${c.req.query("q")}%` : null;

  const where = `${scope.clause} AND (? IS NULL OR b.status = ?)
    AND (? IS NULL OR b.reference LIKE ? OR c.full_name LIKE ?)`;

  const rows = await c.env.DB.prepare(
    `SELECT b.id, b.reference, b.status, b.scheduled_start_at, b.scheduled_end_at, b.recurrence,
            b.price_amount, b.currency, b.created_at, s.name AS service_name, c.full_name AS client_name,
            l.name AS locality_name, a.name AS agency_name,
            (SELECT COUNT(*) FROM assignments x WHERE x.booking_id = b.id AND x.status IN ('proposed','accepted')) AS workers_count
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN clients c ON c.id = b.client_id
       LEFT JOIN localities l ON l.id = b.locality_id
       LEFT JOIN agencies a ON a.id = b.agency_id
      WHERE ${where}
      ORDER BY b.scheduled_start_at DESC
      LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, status, status, search, search, search, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM bookings b JOIN clients c ON c.id = b.client_id WHERE ${where}`,
  )
    .bind(...scope.params, status, status, search, search, search)
    .first<{ n: number }>();

  return c.json({ items: rows.results ?? [], page, pageSize, total: total?.n ?? 0 });
});

async function loadBooking(
  c: Parameters<typeof requirePermission>[0],
  auth: AuthContext,
  id: string,
) {
  const scope = bookingScope(auth, "b");
  const row = await c.env.DB.prepare(
    `SELECT b.*, s.name AS service_name, s.slug AS service_slug, s.requires_regulatory_approval,
            c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
            l.name AS locality_name, a.name AS agency_name, bb.full_name AS beneficiary_name
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN clients c ON c.id = b.client_id
       LEFT JOIN beneficiaries bb ON bb.id = b.beneficiary_id
       LEFT JOIN localities l ON l.id = b.locality_id
       LEFT JOIN agencies a ON a.id = b.agency_id
      WHERE b.id = ? AND ${scope.clause}`,
  )
    .bind(id, ...scope.params)
    .first<Record<string, unknown>>();
  if (!row) throw notFound("Réservation introuvable.");
  return row;
}

router.get("/bookings/:id", async (c) => {
  const auth = requirePermission(c, "bookings.read");
  const booking = await loadBooking(c, auth, c.req.param("id"));
  const bookingId = String(booking.id);

  const assignments = await c.env.DB.prepare(
    `SELECT a.id, a.status, a.notes, a.assigned_at, a.responded_at, u.full_name AS worker_name,
            u.id AS worker_user_id, u.worker_kind
       FROM assignments a JOIN users u ON u.id = a.worker_user_id
      WHERE a.booking_id = ? ORDER BY a.assigned_at`,
  )
    .bind(bookingId)
    .all<Record<string, unknown>>();

  const intervention = await c.env.DB.prepare(
    `SELECT i.*, u.full_name AS worker_name FROM interventions i
       LEFT JOIN users u ON u.id = i.worker_user_id WHERE i.booking_id = ?`,
  )
    .bind(bookingId)
    .first<Record<string, unknown>>();

  const reports = await c.env.DB.prepare(
    `SELECT r.id, r.summary, r.observations, r.created_at, u.full_name AS author_name
       FROM reports r JOIN users u ON u.id = r.author_user_id
      WHERE r.intervention_id IN (SELECT id FROM interventions WHERE booking_id = ?)
      ORDER BY r.created_at DESC`,
  )
    .bind(bookingId)
    .all<Record<string, unknown>>();

  const incidents = await c.env.DB.prepare(
    `SELECT id, reference, severity, category, status, created_at
       FROM incidents WHERE booking_id = ? ORDER BY created_at DESC`,
  )
    .bind(bookingId)
    .all<Record<string, unknown>>();

  const documents = await c.env.DB.prepare(
    `SELECT id, reference, file_name, content_type, size_bytes, visibility, created_at
       FROM documents WHERE owner_type = 'booking' AND owner_id = ? AND deleted_at IS NULL
      ORDER BY created_at DESC`,
  )
    .bind(bookingId)
    .all<Record<string, unknown>>();

  const evaluation = await c.env.DB.prepare(
    "SELECT id, rating, comment, created_at FROM evaluations WHERE booking_id = ?",
  )
    .bind(bookingId)
    .first<Record<string, unknown>>();

  return c.json({
    booking,
    assignments: assignments.results ?? [],
    intervention,
    reports: reports.results ?? [],
    incidents: incidents.results ?? [],
    documents: documents.results ?? [],
    evaluation,
  });
});

const baseSchema = z.object({
  client_id: z.string().trim().min(1),
  beneficiary_id: z.string().trim().optional(),
  service_id: z.string().trim().min(1),
  agency_id: z.string().trim().optional(),
  scheduled_start_at: z.string().trim().min(4),
  scheduled_end_at: z.string().trim().optional(),
  recurrence: z.string().trim().max(60).optional(),
  price_amount: z.coerce.number().int().min(0).optional(),
  address_line: z.string().trim().max(300).optional(),
  locality_id: z.string().trim().optional(),
  access_notes: z.string().trim().max(1000).optional(),
  security_notes: z.string().trim().max(1000).optional(),
});

router.post("/bookings", async (c) => {
  const auth = requirePermission(c, "bookings.write");
  const input = await parseBody(c, baseSchema);

  const client = await c.env.DB.prepare("SELECT id, agency_id FROM clients WHERE id = ?")
    .bind(input.client_id)
    .first<{ id: string; agency_id: string | null }>();
  if (!client) throw notFound("Client introuvable.");

  const service = await c.env.DB.prepare("SELECT id, status FROM services WHERE id = ?")
    .bind(input.service_id)
    .first<{ id: string; status: string }>();
  if (!service) throw notFound("Prestation introuvable.");
  if (service.status !== "active") throw conflict("Cette prestation n'est pas ouverte à la commande.");

  const id = newId("bok");
  const reference = newReference("booking");
  await c.env.DB.prepare(
    `INSERT INTO bookings (id, reference, client_id, beneficiary_id, service_id, agency_id, status,
       scheduled_start_at, scheduled_end_at, recurrence, price_amount, currency, address_line, locality_id,
       access_notes, security_notes, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, 'XOF', ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      reference,
      client.id,
      input.beneficiary_id ?? null,
      service.id,
      input.agency_id ?? client.agency_id ?? auth.user.agency_id,
      input.scheduled_start_at,
      input.scheduled_end_at ?? null,
      input.recurrence ?? null,
      input.price_amount ?? null,
      input.address_line ?? null,
      input.locality_id ?? null,
      input.access_notes ?? null,
      input.security_notes ?? null,
      auth.user.id,
      nowIso(),
      nowIso(),
    )
    .run();

  await notifyClientUser(c.env, client.id, {
    type: "booking.created",
    title: "Réservation enregistrée",
    body: `Réservation ${reference} pour le ${input.scheduled_start_at}.`,
    data: { booking_id: id, reference },
  });
  await audit(c, { action: "booking.created", entityType: "booking", entityId: id, metadata: { reference } });
  return c.json({ id, reference }, 201);
});

const updateSchema = baseSchema.partial().extend({
  status: z
    .enum(["confirmed", "assigned", "in_progress", "completed", "cancelled", "no_show"])
    .optional(),
  cancellation_reason: z.string().trim().max(500).optional(),
});

router.patch("/bookings/:id", async (c) => {
  const auth = requirePermission(c, "bookings.write");
  const id = c.req.param("id");
  const input = await parseBody(c, updateSchema);
  const booking = await loadBooking(c, auth, id);
  const current = String(booking.status);

  if (input.status && !(TRANSITIONS[current] ?? []).includes(input.status)) {
    throw conflict(`Transition non autorisée : ${current} → ${input.status}.`);
  }

  const fields: Record<string, unknown> = {
    beneficiary_id: input.beneficiary_id,
    scheduled_start_at: input.scheduled_start_at,
    scheduled_end_at: input.scheduled_end_at,
    recurrence: input.recurrence,
    price_amount: input.price_amount,
    address_line: input.address_line,
    locality_id: input.locality_id,
    access_notes: input.access_notes,
    security_notes: input.security_notes,
    status: input.status,
    cancellation_reason: input.cancellation_reason,
    agency_id: input.agency_id,
    confirmed_at: input.status === "confirmed" ? nowIso() : undefined,
    completed_at: input.status === "completed" ? nowIso() : undefined,
    cancelled_at: input.status === "cancelled" ? nowIso() : undefined,
  };
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  if (entries.length === 0) throw conflict("Aucune modification fournie.");

  await c.env.DB.prepare(
    `UPDATE bookings SET ${entries.map(([column]) => `${column} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
  )
    .bind(...entries.map(([, value]) => value), nowIso(), id)
    .run();

  if (input.status) {
    await notifyClientUser(c.env, String(booking.client_id), {
      type: "booking.status_changed",
      title: "Votre réservation a été mise à jour",
      body: `Réservation ${booking.reference} : ${input.status}.`,
      data: { booking_id: id, status: input.status },
    });
  }

  await audit(c, {
    action: "booking.updated",
    entityType: "booking",
    entityId: id,
    metadata: { from: current, to: input.status ?? current, fields: entries.map(([key]) => key) },
  });
  return c.json({ ok: true, status: input.status ?? current });
});

router.post("/bookings/:id/cancel", async (c) => {
  const auth = requirePermission(c, "bookings.write");
  const id = c.req.param("id");
  const input = await parseBody(c, z.object({ reason: z.string().trim().min(3).max(500) }));
  const booking = await loadBooking(c, auth, id);

  if (["completed", "cancelled"].includes(String(booking.status))) {
    throw conflict("Cette réservation ne peut plus être annulée.");
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = ?, cancellation_reason = ?, updated_at = ? WHERE id = ?`,
    ).bind(nowIso(), input.reason, nowIso(), id),
    c.env.DB.prepare(
      `UPDATE assignments SET status = 'cancelled', responded_at = ?
        WHERE booking_id = ? AND status IN ('proposed','accepted')`,
    ).bind(nowIso(), id),
    c.env.DB.prepare(
      `UPDATE interventions SET status = 'aborted', updated_at = ?
        WHERE booking_id = ? AND status IN ('scheduled','in_progress')`,
    ).bind(nowIso(), id),
  ]);

  await notifyClientUser(c.env, String(booking.client_id), {
    type: "booking.cancelled",
    title: "Réservation annulée",
    body: `Réservation ${booking.reference} annulée : ${input.reason}`,
    data: { booking_id: id },
  });
  await audit(c, {
    action: "booking.cancelled",
    entityType: "booking",
    entityId: id,
    metadata: { reason: input.reason },
  });
  return c.json({ ok: true });
});

router.get("/bookings/:id/candidates", async (c) => {
  const auth = requirePermission(c, "assignments.write");
  const booking = await loadBooking(c, auth, c.req.param("id"));

  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.worker_kind, wp.status AS verification_status, wp.skills, wp.service_areas,
            (SELECT COUNT(*) FROM assignments a2 JOIN bookings b2 ON b2.id = a2.booking_id
              WHERE a2.worker_user_id = u.id AND a2.status IN ('proposed','accepted')
                AND b2.status IN ('confirmed','assigned','in_progress')
                AND b2.scheduled_start_at = ?) AS conflicting_bookings
       FROM users u JOIN worker_profiles wp ON wp.user_id = u.id
      WHERE u.status = 'active' AND wp.status = 'verified'
        AND (? IS NULL OR u.agency_id = ?)
      ORDER BY wp.worker_kind, u.full_name`,
  )
    .bind(String(booking.scheduled_start_at), auth.user.agency_id, auth.user.agency_id)
    .all<Record<string, unknown>>();

  return c.json({ items: rows.results ?? [] });
});

export default router;
