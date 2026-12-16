import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { requireAuth } from "../lib/access";
import { audit } from "../lib/audit";
import { badRequest, forbidden, notFound, nowIso } from "../lib/http";
import { generateClientAlerts } from "../lib/reminders";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

router.get("/overview", async (c) => {
  const auth = requireAuth(c);
  const userId = auth.user.id;
  const scope = auth.user.data_scope;

  if (scope === "self") {
    const client = await c.env.DB.prepare("SELECT id FROM clients WHERE user_id = ?")
      .bind(userId)
      .first<{ id: string }>();
    if (!client) {
      return c.json({
        role: auth.user.role_code,
        client_id: null,
        upcoming: [],
        recent_requests: [],
        alerts: [],
        due_invoices: [],
      });
    }

    const upcoming = await c.env.DB.prepare(
      `SELECT b.id, b.reference, b.status, b.scheduled_start_at, s.name AS service_name
         FROM bookings b JOIN services s ON s.id = b.service_id
        WHERE b.client_id = ? AND b.status IN ('pending','confirmed','assigned','in_progress')
        ORDER BY b.scheduled_start_at LIMIT 5`,
    )
      .bind(client.id)
      .all<Record<string, unknown>>();

    const requests = await c.env.DB.prepare(
      `SELECT r.id, r.reference, r.status, r.created_at, s.name AS service_name
         FROM service_requests r JOIN services s ON s.id = r.service_id
        WHERE r.client_id = ? ORDER BY r.created_at DESC LIMIT 5`,
    )
      .bind(client.id)
      .all<Record<string, unknown>>();

    const counts = await c.env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM service_requests
            WHERE client_id = ? AND status IN ('submitted','under_review','quoted')) AS open_requests,
         (SELECT COUNT(*) FROM bookings
            WHERE client_id = ? AND status IN ('pending','confirmed','assigned')) AS upcoming_bookings,
         (SELECT COUNT(*) FROM bookings WHERE client_id = ? AND status = 'completed') AS completed_bookings,
         (SELECT COALESCE(SUM(total - amount_paid), 0) FROM invoices
            WHERE client_id = ? AND status IN ('issued','partially_paid')) AS outstanding_amount,
         (SELECT COUNT(*) FROM beneficiaries WHERE client_id = ?) AS beneficiaries,
         (SELECT COUNT(*) FROM notifications WHERE user_id = ? AND status = 'unread') AS unread`,
    )
      .bind(client.id, client.id, client.id, client.id, client.id, userId)
      .first<Record<string, number>>();

    const alerts = await generateClientAlerts(c.env, userId, client.id);
    const dueInvoices = await c.env.DB.prepare(
      `SELECT id, reference, status, total, amount_paid, currency, due_at
         FROM invoices
        WHERE client_id = ? AND status IN ('issued','partially_paid')
        ORDER BY (due_at IS NULL), due_at
        LIMIT 5`,
    )
      .bind(client.id)
      .all<Record<string, unknown>>();

    return c.json({
      role: auth.user.role_code,
      client_id: client.id,
      counts: counts ?? {},
      upcoming: upcoming.results ?? [],
      recent_requests: requests.results ?? [],
      alerts,
      due_invoices: dueInvoices.results ?? [],
    });
  }

  if (scope === "own") {
    const assignments = await c.env.DB.prepare(
      `SELECT a.id, a.status, b.id AS booking_id, b.reference, b.scheduled_start_at, b.scheduled_end_at,
              s.name AS service_name
         FROM assignments a
         JOIN bookings b ON b.id = a.booking_id
         JOIN services s ON s.id = b.service_id
        WHERE a.worker_user_id = ? AND a.status IN ('proposed','accepted')
        ORDER BY b.scheduled_start_at LIMIT 10`,
    )
      .bind(userId)
      .all<Record<string, unknown>>();

    const interventions = await c.env.DB.prepare(
      `SELECT i.id, i.status, b.reference, b.scheduled_start_at, s.name AS service_name
         FROM interventions i
         JOIN bookings b ON b.id = i.booking_id
         JOIN services s ON s.id = b.service_id
        WHERE i.worker_user_id = ? AND i.status IN ('scheduled','in_progress')
        ORDER BY b.scheduled_start_at LIMIT 10`,
    )
      .bind(userId)
      .all<Record<string, unknown>>();

    const profile = await c.env.DB.prepare(
      "SELECT status, headline FROM worker_profiles WHERE user_id = ?",
    )
      .bind(userId)
      .first<{ status: string; headline: string | null }>();

    const unread = await c.env.DB.prepare(
      "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND status = 'unread'",
    )
      .bind(userId)
      .first<{ n: number }>();

    return c.json({
      role: auth.user.role_code,
      profile,
      assignments: assignments.results ?? [],
      interventions: interventions.results ?? [],
      unread: unread?.n ?? 0,
      now: nowIso(),
    });
  }

  const agencyFilter = scope === "all" ? null : auth.user.agency_id;
  const counts = await c.env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM service_requests
          WHERE status IN ('submitted','under_review') AND (? IS NULL OR agency_id = ?)) AS pending_requests,
       (SELECT COUNT(*) FROM bookings
          WHERE status IN ('pending','confirmed','assigned','in_progress') AND (? IS NULL OR agency_id = ?)) AS active_bookings,
       (SELECT COUNT(*) FROM incidents WHERE status <> 'resolved') AS open_incidents,
       (SELECT COUNT(*) FROM notifications WHERE user_id = ? AND status = 'unread') AS unread`,
  )
    .bind(agencyFilter, agencyFilter, agencyFilter, agencyFilter, userId)
    .first<Record<string, number>>();

  const upcoming = await c.env.DB.prepare(
    `SELECT b.id, b.reference, b.status, b.scheduled_start_at, s.name AS service_name,
            c.full_name AS client_name
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN clients c ON c.id = b.client_id
      WHERE b.scheduled_start_at >= ? AND b.status IN ('confirmed','assigned','in_progress')
        AND (? IS NULL OR b.agency_id = ?)
      ORDER BY b.scheduled_start_at LIMIT 8`,
  )
    .bind(nowIso(), agencyFilter, agencyFilter)
    .all<Record<string, unknown>>();

  return c.json({
    role: auth.user.role_code,
    counts: counts ?? {},
    today: upcoming.results ?? [],
  });
});

/** Alertes et échéances du client connecté : générées à la demande, dédupliquées en base. */
router.get("/alerts", async (c) => {
  const auth = requireAuth(c);
  if (auth.user.data_scope !== "self") return c.json({ alerts: [], due_invoices: [] });

  const client = await c.env.DB.prepare("SELECT id FROM clients WHERE user_id = ?")
    .bind(auth.user.id)
    .first<{ id: string }>();
  if (!client) return c.json({ alerts: [], due_invoices: [] });

  const alerts = await generateClientAlerts(c.env, auth.user.id, client.id);
  const dueInvoices = await c.env.DB.prepare(
    `SELECT id, reference, status, total, amount_paid, currency, due_at
       FROM invoices
      WHERE client_id = ? AND status IN ('issued','partially_paid')
      ORDER BY (due_at IS NULL), due_at
      LIMIT 10`,
  )
    .bind(client.id)
    .all<Record<string, unknown>>();

  return c.json({ alerts, due_invoices: dueInvoices.results ?? [], now: nowIso() });
});

router.get("/me/assignments", async (c) => {
  const auth = requireAuth(c);
  if (auth.user.data_scope !== "own") {
    return c.json({ items: [] });
  }

  const rows = await c.env.DB.prepare(
    `SELECT a.id, a.status, a.proposed_at, a.responded_at,
            b.id AS booking_id, b.reference, b.status AS booking_status,
            b.scheduled_start_at, b.scheduled_end_at, b.recurrence,
            s.name AS service_name, cl.full_name AS client_name,
            l.name AS locality_name, i.id AS intervention_id, i.status AS intervention_status
       FROM assignments a
       JOIN bookings b ON b.id = a.booking_id
       JOIN services s ON s.id = b.service_id
       JOIN clients cl ON cl.id = b.client_id
       LEFT JOIN localities l ON l.id = b.locality_id
       LEFT JOIN interventions i ON i.booking_id = b.id AND i.worker_user_id = a.worker_user_id
      WHERE a.worker_user_id = ?
      ORDER BY b.scheduled_start_at DESC LIMIT 100`,
  )
    .bind(auth.user.id)
    .all<Record<string, unknown>>();

  return c.json({ items: rows.results ?? [] });
});

router.get("/me/worker", async (c) => {
  const auth = requireAuth(c);
  if (auth.user.data_scope !== "own") {
    throw forbidden("Réservé aux intervenants.");
  }

  const profile = await c.env.DB.prepare(
    `SELECT wp.*, u.full_name, u.email, u.phone, u.status AS user_status
       FROM worker_profiles wp JOIN users u ON u.id = wp.user_id
      WHERE wp.user_id = ?`,
  )
    .bind(auth.user.id)
    .first<Record<string, unknown>>();
  if (!profile) throw notFound("Profil intervenant introuvable.");

  const [availability, absences] = await Promise.all([
    c.env.DB.prepare(
      "SELECT id, weekday, start_time, end_time FROM worker_availability WHERE worker_user_id = ? ORDER BY weekday, start_time",
    )
      .bind(auth.user.id)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(
      "SELECT id, start_date, end_date, reason, status, created_at FROM worker_absences WHERE worker_user_id = ? ORDER BY start_date DESC LIMIT 20",
    )
      .bind(auth.user.id)
      .all<Record<string, unknown>>(),
  ]);

  return c.json({
    profile,
    availability: availability.results ?? [],
    absences: absences.results ?? [],
  });
});

router.patch("/me/worker", async (c) => {
  const auth = requireAuth(c);
  if (auth.user.data_scope !== "own") {
    throw forbidden("Réservé aux intervenants.");
  }

  const input = await parseBody(
    c,
    z.object({
      headline: z.string().trim().max(160).optional(),
      bio: z.string().trim().max(2000).optional(),
      skills: z.string().trim().max(1000).optional(),
      qualifications: z.string().trim().max(1000).optional(),
      experience_years: z.coerce.number().int().min(0).max(70).optional(),
      service_areas: z.string().trim().max(500).optional(),
      max_weekly_hours: z.coerce.number().int().min(1).max(80).optional(),
    }),
  );

  const allowed = [
    "headline",
    "bio",
    "skills",
    "qualifications",
    "experience_years",
    "service_areas",
    "max_weekly_hours",
  ] as const;
  const assignments: string[] = [];
  const values: unknown[] = [];
  for (const column of allowed) {
    const value = input[column];
    if (value !== undefined) {
      assignments.push(`${column} = ?`);
      values.push(value);
    }
  }
  if (assignments.length === 0) throw badRequest("Aucune modification fournie.");

  await c.env.DB.prepare(
    `UPDATE worker_profiles SET ${assignments.join(", ")}, updated_at = ? WHERE user_id = ?`,
  )
    .bind(...values, nowIso(), auth.user.id)
    .run();

  await audit(c, { action: "worker.profile_updated", entityType: "user", entityId: auth.user.id });
  return c.json({ ok: true });
});

export default router;
