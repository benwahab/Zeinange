import { Hono } from "hono";
import type { AppEnv } from "../env";
import { requireAuth } from "../lib/access";
import { nowIso } from "../lib/http";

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
      return c.json({ role: auth.user.role_code, client_id: null, upcoming: [], recent_requests: [] });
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
         (SELECT COUNT(*) FROM bookings WHERE client_id = ? AND status = 'completed') AS completed,
         (SELECT COUNT(*) FROM beneficiaries WHERE client_id = ?) AS beneficiaries,
         (SELECT COUNT(*) FROM notifications WHERE user_id = ? AND status = 'unread') AS unread`,
    )
      .bind(client.id, client.id, userId)
      .first<{ completed: number; beneficiaries: number; unread: number }>();

    return c.json({
      role: auth.user.role_code,
      client_id: client.id,
      counts: {
        completed: counts?.completed ?? 0,
        beneficiaries: counts?.beneficiaries ?? 0,
        unread: counts?.unread ?? 0,
      },
      upcoming: upcoming.results ?? [],
      recent_requests: requests.results ?? [],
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

export default router;
