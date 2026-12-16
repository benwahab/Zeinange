import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, AuthContext } from "../env";
import { bookingScope, interventionScope, requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { conflict, forbidden, notFound, nowIso, pagination } from "../lib/http";
import { newId, newReference } from "../lib/ids";
import { notifyClientUser, notifyPermission, notifyUser } from "../lib/notify";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

// ------------------------------------------------------------------ affectations

const assignSchema = z.object({
  worker_user_id: z.string().trim().min(1),
  notes: z.string().trim().max(500).optional(),
});

router.post("/bookings/:id/assignments", async (c) => {
  const auth = requirePermission(c, "assignments.write");
  const id = c.req.param("id");
  const input = await parseBody(c, assignSchema);
  const scope = bookingScope(auth, "b");

  const booking = await c.env.DB.prepare(
    `SELECT b.id, b.reference, b.status, b.agency_id, s.name AS service_name
       FROM bookings b JOIN services s ON s.id = b.service_id
      WHERE b.id = ? AND ${scope.clause}`,
  )
    .bind(id, ...scope.params)
    .first<{
      id: string;
      reference: string;
      status: string;
      agency_id: string | null;
      service_name: string;
    }>();
  if (!booking) throw notFound("Réservation introuvable.");
  if (!["pending", "confirmed", "assigned"].includes(booking.status)) {
    throw conflict("Cette réservation n'accepte plus d'affectation.");
  }

  const worker = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.status, wp.status AS verification_status
       FROM users u LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      WHERE u.id = ? AND u.worker_kind IS NOT NULL`,
  )
    .bind(input.worker_user_id)
    .first<{ id: string; full_name: string; status: string; verification_status: string | null }>();
  if (!worker) throw notFound("Intervenant introuvable.");
  if (worker.status !== "active") throw conflict("Cet intervenant n'est pas actif.");
  if (worker.verification_status !== "verified") throw conflict("Cet intervenant n'est pas encore vérifié.");

  const existing = await c.env.DB.prepare(
    `SELECT id FROM assignments WHERE booking_id = ? AND worker_user_id = ? AND status <> 'cancelled'`,
  )
    .bind(id, worker.id)
    .first();
  if (existing) throw conflict("Cet intervenant est déjà affecté à cette réservation.");

  const assignmentId = newId("asg");
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO assignments (id, booking_id, worker_user_id, assigned_by, status, notes, assigned_at)
       VALUES (?, ?, ?, ?, 'proposed', ?, ?)`,
    ).bind(assignmentId, id, worker.id, auth.user.id, input.notes ?? null, nowIso()),
    c.env.DB.prepare(
      `INSERT INTO interventions (id, booking_id, assignment_id, worker_user_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'scheduled', ?, ?)
       ON CONFLICT(booking_id) DO UPDATE SET assignment_id = excluded.assignment_id,
         worker_user_id = excluded.worker_user_id, updated_at = excluded.updated_at`,
    ).bind(newId("itv"), id, assignmentId, worker.id, nowIso(), nowIso()),
    c.env.DB.prepare(
      `UPDATE bookings SET status = CASE WHEN status IN ('pending','confirmed') THEN 'assigned' ELSE status END,
         updated_at = ? WHERE id = ?`,
    ).bind(nowIso(), id),
  ]);

  await notifyUser(c.env, worker.id, {
    type: "assignment.proposed",
    title: "Nouvelle mission proposée",
    body: `Réservation ${booking.reference} — ${booking.service_name}`,
    data: { booking_id: id, assignment_id: assignmentId },
  });
  await audit(c, {
    action: "assignment.created",
    entityType: "assignment",
    entityId: assignmentId,
    metadata: { booking_id: id, worker_user_id: worker.id },
  });

  return c.json({ id: assignmentId }, 201);
});

const assignmentUpdateSchema = z.object({
  status: z.enum(["accepted", "declined", "cancelled", "completed"]),
  notes: z.string().trim().max(500).optional(),
});

router.patch("/assignments/:id", async (c) => {
  const auth = c.get("auth");
  if (!auth) throw forbidden("Authentification requise.");
  const id = c.req.param("id");
  const input = await parseBody(c, assignmentUpdateSchema);

  const assignment = await c.env.DB.prepare(
    `SELECT a.id, a.status, a.booking_id, a.worker_user_id, b.reference, b.client_id
       FROM assignments a JOIN bookings b ON b.id = a.booking_id WHERE a.id = ?`,
  )
    .bind(id)
    .first<{
      id: string;
      status: string;
      booking_id: string;
      worker_user_id: string;
      reference: string;
      client_id: string;
    }>();
  if (!assignment) throw notFound("Affectation introuvable.");

  const isOwn = assignment.worker_user_id === auth.user.id;
  const canManage = auth.permissions.has("assignments.write");
  const isDecision = ["accepted", "declined"].includes(input.status);

  if (isDecision && !isOwn && !canManage) {
    throw forbidden("Seul l'intervenant concerné peut répondre à cette proposition.");
  }
  if (!isDecision && !canManage) throw forbidden("Permission requise : assignments.write.");
  if (assignment.status !== "proposed" && isDecision) {
    throw conflict("Cette proposition a déjà reçu une réponse.");
  }

  await c.env.DB.prepare(
    "UPDATE assignments SET status = ?, notes = COALESCE(?, notes), responded_at = ? WHERE id = ?",
  )
    .bind(input.status, input.notes ?? null, nowIso(), id)
    .run();

  if (input.status === "declined" || input.status === "cancelled") {
    const remaining = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM assignments
        WHERE booking_id = ? AND status IN ('proposed','accepted') AND id <> ?`,
    )
      .bind(assignment.booking_id, id)
      .first<{ n: number }>();

    if ((remaining?.n ?? 0) === 0) {
      await c.env.DB.batch([
        c.env.DB.prepare(
          `UPDATE bookings SET status = CASE WHEN status = 'assigned' THEN 'confirmed' ELSE status END,
             updated_at = ? WHERE id = ?`,
        ).bind(nowIso(), assignment.booking_id),
        c.env.DB.prepare(
          `UPDATE interventions SET status = 'aborted', updated_at = ?
            WHERE booking_id = ? AND status = 'scheduled'`,
        ).bind(nowIso(), assignment.booking_id),
      ]);
    }
  }

  if (input.status === "accepted") {
    await notifyPermission(
      c.env,
      "assignments.write",
      {
        type: "assignment.accepted",
        title: "Mission acceptée",
        body: `Réservation ${assignment.reference} acceptée par l'intervenant.`,
        data: { booking_id: assignment.booking_id, assignment_id: id },
      },
      auth.user.data_scope === "all" ? null : auth.user.agency_id,
    );
  }

  await audit(c, {
    action: "assignment.status_changed",
    entityType: "assignment",
    entityId: id,
    metadata: { status: input.status, by_worker: isOwn },
  });
  return c.json({ ok: true, status: input.status });
});

// ------------------------------------------------------------------ interventions

router.get("/interventions", async (c) => {
  const auth = requirePermission(c, "interventions.read");
  const scope = interventionScope(auth, "i");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const status = c.req.query("status") ?? null;

  const rows = await c.env.DB.prepare(
    `SELECT i.id, i.status, i.check_in_at, i.check_out_at, b.id AS booking_id, b.reference,
            b.scheduled_start_at, b.scheduled_end_at, s.name AS service_name, cl.full_name AS client_name,
            l.name AS locality_name, b.address_line, b.access_notes, u.full_name AS worker_name,
            (SELECT COUNT(*) FROM reports r WHERE r.intervention_id = i.id) AS reports_count
       FROM interventions i
       JOIN bookings b ON b.id = i.booking_id
       JOIN services s ON s.id = b.service_id
       JOIN clients cl ON cl.id = b.client_id
       LEFT JOIN localities l ON l.id = b.locality_id
       LEFT JOIN users u ON u.id = i.worker_user_id
      WHERE ${scope.clause} AND (? IS NULL OR i.status = ?)
      ORDER BY b.scheduled_start_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, status, status, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM interventions i WHERE ${scope.clause}`,
  )
    .bind(...scope.params)
    .first<{ n: number }>();

  return c.json({ items: rows.results ?? [], page, pageSize, total: total?.n ?? 0 });
});

async function loadIntervention(
  c: Parameters<typeof requirePermission>[0],
  auth: AuthContext,
  id: string,
) {
  const scope = interventionScope(auth, "i");
  const row = await c.env.DB.prepare(
    `SELECT i.*, b.reference AS booking_reference, b.status AS booking_status, b.scheduled_start_at,
            b.scheduled_end_at, b.address_line, b.access_notes, b.security_notes, b.client_id,
            s.name AS service_name, cl.full_name AS client_name, u.full_name AS worker_name
       FROM interventions i
       JOIN bookings b ON b.id = i.booking_id
       JOIN services s ON s.id = b.service_id
       JOIN clients cl ON cl.id = b.client_id
       LEFT JOIN users u ON u.id = i.worker_user_id
      WHERE i.id = ? AND ${scope.clause}`,
  )
    .bind(id, ...scope.params)
    .first<Record<string, unknown>>();
  if (!row) throw notFound("Intervention introuvable.");
  return row;
}

router.get("/interventions/:id", async (c) => {
  const auth = requirePermission(c, "interventions.read");
  const intervention = await loadIntervention(c, auth, c.req.param("id"));
  const reports = await c.env.DB.prepare(
    `SELECT r.id, r.summary, r.observations, r.created_at, u.full_name AS author_name
       FROM reports r JOIN users u ON u.id = r.author_user_id
      WHERE r.intervention_id = ? ORDER BY r.created_at DESC`,
  )
    .bind(intervention.id as string)
    .all<Record<string, unknown>>();
  return c.json({ intervention, reports: reports.results ?? [] });
});

router.post("/interventions/:id/check-in", async (c) => {
  const auth = requirePermission(c, "interventions.write");
  const id = c.req.param("id");
  const input = await parseBody(c, z.object({ note: z.string().trim().max(500).optional() }));
  const intervention = await loadIntervention(c, auth, id);

  if (intervention.worker_user_id !== auth.user.id && !["all", "agency"].includes(auth.user.data_scope)) {
    throw forbidden("Seul l'intervenant affecté peut prendre ce service.");
  }
  if (intervention.status !== "scheduled") throw conflict("Ce service n'est pas en attente de prise.");

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE interventions SET status = 'in_progress', check_in_at = ?, check_in_note = ?, updated_at = ?
        WHERE id = ?`,
    ).bind(nowIso(), input.note ?? null, nowIso(), id),
    c.env.DB.prepare("UPDATE bookings SET status = 'in_progress', updated_at = ? WHERE id = ?").bind(
      nowIso(),
      String(intervention.booking_id),
    ),
  ]);

  await notifyPermission(
    c.env,
    "interventions.read",
    {
      type: "intervention.check_in",
      title: "Prise de service",
      body: `${intervention.service_name} — ${intervention.booking_reference}`,
      data: { intervention_id: id, booking_id: intervention.booking_id },
    },
    auth.user.data_scope === "all" ? null : auth.user.agency_id,
  );
  await audit(c, {
    action: "intervention.check_in",
    entityType: "intervention",
    entityId: id,
    metadata: { booking_id: intervention.booking_id },
  });
  return c.json({ ok: true, status: "in_progress" });
});

router.post("/interventions/:id/check-out", async (c) => {
  const auth = requirePermission(c, "interventions.write");
  const id = c.req.param("id");
  const input = await parseBody(c, z.object({ note: z.string().trim().max(1000).optional() }));
  const intervention = await loadIntervention(c, auth, id);

  if (intervention.worker_user_id !== auth.user.id && !["all", "agency"].includes(auth.user.data_scope)) {
    throw forbidden("Seul l'intervenant affecté peut clôturer ce service.");
  }
  if (intervention.status !== "in_progress") throw conflict("Ce service n'est pas en cours.");

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE interventions SET status = 'completed', check_out_at = ?, check_out_note = ?, updated_at = ?
        WHERE id = ?`,
    ).bind(nowIso(), input.note ?? null, nowIso(), id),
    c.env.DB.prepare(
      `UPDATE bookings SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?`,
    ).bind(nowIso(), nowIso(), String(intervention.booking_id)),
    c.env.DB.prepare(
      `UPDATE assignments SET status = 'completed', responded_at = ?
        WHERE booking_id = ? AND status IN ('accepted','proposed')`,
    ).bind(nowIso(), String(intervention.booking_id)),
  ]);

  await notifyClientUser(c.env, String(intervention.client_id), {
    type: "intervention.completed",
    title: "Prestation terminée",
    body: `La prestation ${intervention.service_name} est terminée.`,
    data: { intervention_id: id, booking_id: intervention.booking_id },
  });
  await audit(c, {
    action: "intervention.check_out",
    entityType: "intervention",
    entityId: id,
    metadata: { booking_id: intervention.booking_id },
  });
  return c.json({ ok: true, status: "completed" });
});

const reportSchema = z.object({
  summary: z.string().trim().min(5).max(2000),
  observations: z.string().trim().max(2000).optional(),
});

router.post("/interventions/:id/reports", async (c) => {
  const auth = requirePermission(c, "interventions.report");
  const id = c.req.param("id");
  const input = await parseBody(c, reportSchema);
  const intervention = await loadIntervention(c, auth, id);

  if (intervention.worker_user_id !== auth.user.id && !["all", "agency"].includes(auth.user.data_scope)) {
    throw forbidden("Seul l'intervenant affecté peut rédiger ce compte rendu.");
  }

  const reportId = newId("rpt");
  await c.env.DB.prepare(
    `INSERT INTO reports (id, intervention_id, author_user_id, summary, observations, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(reportId, id, auth.user.id, input.summary, input.observations ?? null, nowIso())
    .run();

  await notifyPermission(
    c.env,
    "reports.read",
    {
      type: "report.created",
      title: "Nouveau compte rendu",
      body: `${intervention.booking_reference} — ${intervention.service_name}`,
      data: { intervention_id: id, report_id: reportId },
    },
    auth.user.data_scope === "all" ? null : auth.user.agency_id,
  );
  await audit(c, {
    action: "report.created",
    entityType: "report",
    entityId: reportId,
    metadata: { intervention_id: id },
  });
  return c.json({ id: reportId }, 201);
});

// ------------------------------------------------------------------ incidents

router.get("/incidents", async (c) => {
  const auth = requirePermission(c, "incidents.read");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const status = c.req.query("status") ?? null;

  let clause = "1 = 1";
  const params: unknown[] = [];
  if (auth.user.data_scope === "agency") {
    clause = "i.reported_by IN (SELECT id FROM users WHERE agency_id = ?)";
    params.push(auth.user.agency_id);
  } else if (auth.user.data_scope === "own") {
    clause = "i.reported_by = ?";
    params.push(auth.user.id);
  } else if (auth.user.data_scope === "self") {
    clause = "0 = 1";
  }

  const rows = await c.env.DB.prepare(
    `SELECT i.id, i.reference, i.severity, i.category, i.status, i.description, i.created_at,
            i.resolved_at, b.reference AS booking_reference, u.full_name AS reporter_name
       FROM incidents i
       LEFT JOIN bookings b ON b.id = i.booking_id
       JOIN users u ON u.id = i.reported_by
      WHERE ${clause} AND (? IS NULL OR i.status = ?)
      ORDER BY i.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, status, status, pageSize, offset)
    .all<Record<string, unknown>>();

  return c.json({ items: rows.results ?? [], page, pageSize });
});

const incidentSchema = z.object({
  booking_id: z.string().trim().optional(),
  intervention_id: z.string().trim().optional(),
  severity: z.enum(["low", "medium", "high", "critical"]),
  category: z.string().trim().max(80).optional(),
  description: z.string().trim().min(5).max(2000),
});

router.post("/incidents", async (c) => {
  const auth = requirePermission(c, "incidents.write");
  const input = await parseBody(c, incidentSchema);
  const id = newId("inc");
  const reference = newReference("incident");

  await c.env.DB.prepare(
    `INSERT INTO incidents (id, reference, booking_id, intervention_id, reported_by, severity, category,
       description, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
  )
    .bind(
      id,
      reference,
      input.booking_id ?? null,
      input.intervention_id ?? null,
      auth.user.id,
      input.severity,
      input.category ?? null,
      input.description,
      nowIso(),
    )
    .run();

  await notifyPermission(
    c.env,
    "incidents.write",
    {
      type: "incident.created",
      title: input.severity === "critical" ? "Incident critique" : "Incident signalé",
      body: `${reference} — ${input.description.slice(0, 120)}`,
      data: { incident_id: id, reference, severity: input.severity },
    },
    auth.user.data_scope === "all" ? null : auth.user.agency_id,
  );
  await audit(c, {
    action: "incident.created",
    entityType: "incident",
    entityId: id,
    metadata: { reference, severity: input.severity },
  });
  return c.json({ id, reference }, 201);
});

router.patch("/incidents/:id", async (c) => {
  const auth = requirePermission(c, "incidents.write");
  const id = c.req.param("id");
  const input = await parseBody(
    c,
    z.object({
      status: z.enum(["open", "escalated", "resolved"]),
      resolution: z.string().trim().max(1000).optional(),
    }),
  );

  const incident = await c.env.DB.prepare("SELECT id, status FROM incidents WHERE id = ?")
    .bind(id)
    .first<{ id: string; status: string }>();
  if (!incident) throw notFound("Incident introuvable.");
  if (input.status === "resolved" && !input.resolution) {
    throw conflict("La résolution doit être renseignée.");
  }

  await c.env.DB.prepare(
    `UPDATE incidents SET status = ?, resolution = COALESCE(?, resolution), resolved_by = ?, resolved_at = ?
      WHERE id = ?`,
  )
    .bind(
      input.status,
      input.resolution ?? null,
      input.status === "resolved" ? auth.user.id : null,
      input.status === "resolved" ? nowIso() : null,
      id,
    )
    .run();

  await audit(c, {
    action: "incident.status_changed",
    entityType: "incident",
    entityId: id,
    metadata: { from: incident.status, to: input.status },
  });
  return c.json({ ok: true });
});

export default router;
