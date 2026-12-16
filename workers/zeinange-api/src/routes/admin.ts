import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { badRequest, nowIso, pagination } from "../lib/http";
import { sendMail } from "../lib/mailer";
import { loadSettings, SETTINGS_WRITABLE } from "../lib/settings";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

router.get("/audit", async (c) => {
  requirePermission(c, "audit.read");
  const { page, pageSize, offset } = pagination(new URL(c.req.url), 50);
  const action = c.req.query("action") ? `%${c.req.query("action")}%` : null;
  const entityType = c.req.query("entity_type") ?? null;

  const rows = await c.env.DB.prepare(
    `SELECT id, actor_email, actor_role, action, entity_type, entity_id, ip, metadata, created_at
       FROM audit_logs
      WHERE (? IS NULL OR action LIKE ?) AND (? IS NULL OR entity_type = ?)
      ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(action, action, entityType, entityType, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM audit_logs
      WHERE (? IS NULL OR action LIKE ?) AND (? IS NULL OR entity_type = ?)`,
  )
    .bind(action, action, entityType, entityType)
    .first<{ n: number }>();

  return c.json({
    items: (rows.results ?? []).map((row) => ({
      ...row,
      metadata: row.metadata ? JSON.parse(String(row.metadata)) : null,
    })),
    page,
    pageSize,
    total: total?.n ?? 0,
  });
});

router.get("/settings", async (c) => {
  requirePermission(c, "settings.read");
  const rows = await c.env.DB.prepare(
    "SELECT key, value, type, label, updated_at FROM settings ORDER BY key",
  ).all<Record<string, unknown>>();
  return c.json({ items: rows.results ?? [] });
});

router.patch("/settings", async (c) => {
  const auth = requirePermission(c, "settings.write");
  const input = await parseBody(
    c,
    z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  );

  const entries = Object.entries(input);
  if (entries.length === 0) throw badRequest("Aucun paramètre fourni.");

  const statements: D1PreparedStatement[] = [];
  for (const [key, value] of entries) {
    if (!SETTINGS_WRITABLE.has(key)) throw badRequest(`Paramètre non modifiable : ${key}.`);
    statements.push(
      c.env.DB.prepare("UPDATE settings SET value = ?, updated_by = ?, updated_at = ? WHERE key = ?").bind(
        String(value),
        auth.user.id,
        nowIso(),
        key,
      ),
    );
  }
  await c.env.DB.batch(statements);

  await audit(c, {
    action: "settings.updated",
    entityType: "settings",
    metadata: { keys: entries.map(([key]) => key) },
  });
  return c.json({ ok: true });
});

router.get("/settings/features", async (c) => {
  requirePermission(c, "settings.read");
  const settings = await loadSettings(c.env);
  return c.json({
    catalogue_published: settings.catalogue_published === "true",
    security_service_enabled: settings.security_service_enabled === "true",
    email_delivery_configured: Boolean(c.env.EMAIL) && Boolean(settings.email_sender_address),
  });
});

router.get("/email-outbox", async (c) => {
  requirePermission(c, "settings.read");
  const { page, pageSize, offset } = pagination(new URL(c.req.url), 50);
  const status = c.req.query("status") ?? null;

  const rows = await c.env.DB.prepare(
    `SELECT id, to_email, subject, template, status, provider, error, metadata, created_at, sent_at
       FROM email_outbox
      WHERE (? IS NULL OR status = ?)
      ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(status, status, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM email_outbox WHERE (? IS NULL OR status = ?)",
  )
    .bind(status, status)
    .first<{ n: number }>();

  return c.json({
    items: (rows.results ?? []).map((row) => ({
      ...row,
      metadata: row.metadata ? JSON.parse(String(row.metadata)) : null,
    })),
    page,
    pageSize,
    total: total?.n ?? 0,
  });
});

router.post("/email-outbox/:id/retry", async (c) => {
  const auth = requirePermission(c, "settings.write");
  const id = c.req.param("id");
  const row = await c.env.DB.prepare(
    "SELECT id, to_email, subject, body_text, body_html, status FROM email_outbox WHERE id = ?",
  )
    .bind(id)
    .first<{
      id: string;
      to_email: string;
      subject: string;
      body_text: string;
      body_html: string | null;
      status: string;
    }>();
  if (!row) throw badRequest("Message introuvable.");
  if (row.status === "sent") throw badRequest("Ce message a déjà été envoyé.");

  const status = await sendMail(c.env, {
    to: row.to_email,
    subject: row.subject,
    text: row.body_text,
    ...(row.body_html ? { html: row.body_html } : {}),
    template: "retry",
    metadata: { retried_from: row.id, actor: auth.user.id },
  });

  await audit(c, {
    action: "email.retried",
    entityType: "email_outbox",
    entityId: row.id,
    metadata: { status },
  });
  return c.json({ ok: status !== "failed", status });
});

router.get("/stats", async (c) => {
  const auth = requirePermission(c, "reports.read");
  const agencyFilter = auth.user.data_scope === "all" ? null : auth.user.agency_id;

  const scalar = async (sql: string, ...params: unknown[]) => {
    const row = await c.env.DB.prepare(sql)
      .bind(...params)
      .first<{ n: number }>();
    return row?.n ?? 0;
  };

  const clients = await scalar(
    "SELECT COUNT(*) AS n FROM clients WHERE (? IS NULL OR agency_id = ?)",
    agencyFilter,
    agencyFilter,
  );
  const beneficiaries = await scalar(
    `SELECT COUNT(*) AS n FROM beneficiaries b JOIN clients c ON c.id = b.client_id
      WHERE (? IS NULL OR c.agency_id = ?)`,
    agencyFilter,
    agencyFilter,
  );
  const workers = await scalar(
    "SELECT COUNT(*) AS n FROM users u WHERE u.worker_kind IS NOT NULL AND (? IS NULL OR u.agency_id = ?)",
    agencyFilter,
    agencyFilter,
  );
  const verifiedWorkers = await scalar(
    `SELECT COUNT(*) AS n FROM worker_profiles wp JOIN users u ON u.id = wp.user_id
      WHERE wp.status = 'verified' AND (? IS NULL OR u.agency_id = ?)`,
    agencyFilter,
    agencyFilter,
  );

  const requestsByStatus = await c.env.DB.prepare(
    "SELECT status, COUNT(*) AS n FROM service_requests WHERE (? IS NULL OR agency_id = ?) GROUP BY status",
  )
    .bind(agencyFilter, agencyFilter)
    .all<{ status: string; n: number }>();

  const bookingsByStatus = await c.env.DB.prepare(
    "SELECT status, COUNT(*) AS n FROM bookings WHERE (? IS NULL OR agency_id = ?) GROUP BY status",
  )
    .bind(agencyFilter, agencyFilter)
    .all<{ status: string; n: number }>();

  const upcoming = await c.env.DB.prepare(
    `SELECT b.id, b.reference, b.status, b.scheduled_start_at, s.name AS service_name,
            c.full_name AS client_name
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN clients c ON c.id = b.client_id
      WHERE b.scheduled_start_at >= ? AND b.status IN ('pending','confirmed','assigned','in_progress')
        AND (? IS NULL OR b.agency_id = ?)
      ORDER BY b.scheduled_start_at LIMIT 8`,
  )
    .bind(nowIso(), agencyFilter, agencyFilter)
    .all<Record<string, unknown>>();

  const openIncidents = await scalar("SELECT COUNT(*) AS n FROM incidents WHERE status <> 'resolved'");

  const finance = await c.env.DB.prepare(
    `SELECT COALESCE(SUM(inv.total), 0) AS billed, COALESCE(SUM(inv.amount_paid), 0) AS collected
       FROM invoices inv JOIN clients cl ON cl.id = inv.client_id
      WHERE inv.status <> 'void' AND (? IS NULL OR cl.agency_id = ?)`,
  )
    .bind(agencyFilter, agencyFilter)
    .first<{ billed: number; collected: number }>();

  return c.json({
    scope: auth.user.data_scope,
    agency_id: auth.user.agency_id,
    clients,
    beneficiaries,
    workers,
    verified_workers: verifiedWorkers,
    requests_by_status: Object.fromEntries((requestsByStatus.results ?? []).map((row) => [row.status, row.n])),
    bookings_by_status: Object.fromEntries((bookingsByStatus.results ?? []).map((row) => [row.status, row.n])),
    upcoming_bookings: upcoming.results ?? [],
    open_incidents: openIncidents,
    finance: { billed: finance?.billed ?? 0, collected: finance?.collected ?? 0 },
  });
});

export default router;
