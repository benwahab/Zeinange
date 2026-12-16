import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { audit } from "../lib/audit";
import { newId, newReference } from "../lib/ids";
import { nowIso, pagination } from "../lib/http";
import { notifyPermission } from "../lib/notify";
import { enforceRateLimit } from "../lib/rate";
import { featureEnabled, loadSettings } from "../lib/settings";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

router.get("/config", async (c) => {
  const settings = await loadSettings(c.env);
  const securityEnabled = await featureEnabled(c.env, "security_service_enabled");
  const cataloguePublished = await featureEnabled(c.env, "catalogue_published");
  return c.json({
    app: c.env.APP_NAME ?? "ZEINANGE",
    environment: c.env.APP_ENV ?? "production",
    support: {
      phone: settings.support_phone || null,
      email: settings.support_email || null,
    },
    legal: {
      company_name: settings.legal_company_name || null,
      company_address: settings.legal_company_address || null,
      registration_number: settings.legal_registration_number || null,
      privacy_policy_version: settings.privacy_policy_version || null,
      terms_version: settings.terms_version || null,
    },
    flags: {
      security_service_enabled: securityEnabled,
      catalogue_published: cataloguePublished,
    },
    notifications: {
      email: settings.notifications_email_enabled === "true",
      sms: settings.notifications_sms_enabled === "true",
      web_push: settings.notifications_web_push_enabled === "true",
    },
    currency: settings.finance_currency || "XOF",
  });
});

router.get("/catalog", async (c) => {
  const published = await featureEnabled(c.env, "catalogue_published");
  if (!published) return c.json({ categories: [] });
  const securityEnabled = await featureEnabled(c.env, "security_service_enabled");

  const categories = await c.env.DB.prepare(
    `SELECT id, code, name, slug, description, icon, sort_order
       FROM service_categories WHERE status = 'active' ORDER BY sort_order, name`,
  ).all<Record<string, unknown>>();

  const services = await c.env.DB.prepare(
    `SELECT s.id, s.code, s.name, s.slug, s.summary, s.description, s.price_mode, s.price_amount,
            s.currency, s.duration_minutes, s.coverage_notes, s.requirements, s.conditions,
            s.requires_regulatory_approval, s.category_id, s.sort_order
       FROM services s
      WHERE s.status = 'active'
        AND (s.requires_regulatory_approval = 0 OR ? = 1)
      ORDER BY s.sort_order, s.name`,
  )
    .bind(securityEnabled ? 1 : 0)
    .all<Record<string, unknown>>();

  // Une catégorie sans prestation publiable (ex. service non autorisé) n'est pas exposée.
  const visible = (categories.results ?? [])
    .map((category) => ({
      ...category,
      services: (services.results ?? []).filter((s) => s.category_id === category.id),
    }))
    .filter((category) => category.services.length > 0);

  return c.json({ categories: visible, security_service_enabled: securityEnabled });
});

router.get("/catalog/:slug", async (c) => {
  const slug = c.req.param("slug");
  const securityEnabled = await featureEnabled(c.env, "security_service_enabled");
  const service = await c.env.DB.prepare(
    `SELECT s.*, cat.name AS category_name, cat.slug AS category_slug, cat.description AS category_description
       FROM services s JOIN service_categories cat ON cat.id = s.category_id
      WHERE s.slug = ? AND s.status = 'active'
        AND (s.requires_regulatory_approval = 0 OR ? = 1)`,
  )
    .bind(slug, securityEnabled ? 1 : 0)
    .first<Record<string, unknown>>();
  if (!service) {
    return c.json({ error: "not_found", message: "Prestation introuvable." }, 404);
  }
  return c.json({ service });
});

router.get("/locations", async (c) => {
  const regions = await c.env.DB.prepare(
    "SELECT id, code, name FROM regions WHERE is_active = 1 ORDER BY name",
  ).all<Record<string, unknown>>();
  const localities = await c.env.DB.prepare(
    "SELECT id, region_id, name, kind FROM localities WHERE is_active = 1 ORDER BY name",
  ).all<Record<string, unknown>>();
  return c.json({
    regions: (regions.results ?? []).map((region) => ({
      ...region,
      localities: (localities.results ?? []).filter((l) => l.region_id === region.id),
    })),
  });
});

const requestSchema = z.object({
  service_slug: z.string().min(1),
  contact_name: z.string().trim().min(2).max(120),
  contact_phone: z.string().trim().min(6).max(30),
  contact_email: z.union([z.string().trim().email(), z.literal("")]).optional(),
  locality_id: z.string().trim().optional(),
  address_line: z.string().trim().max(300).optional(),
  beneficiary_name: z.string().trim().max(120).optional(),
  preferred_start_at: z.string().trim().optional(),
  frequency: z.string().trim().max(60).optional(),
  duration_minutes: z.coerce.number().int().min(0).max(1440).optional(),
  details: z.string().trim().max(2000).optional(),
  consent: z.literal(true),
  website: z.string().max(0).optional(),
});

router.post("/requests", async (c) => {
  const ip = c.get("clientIp") ?? "unknown";
  await enforceRateLimit(c.env, `public-request:${ip}`, 5, 3600);

  const input = await parseBody(c, requestSchema);
  const securityEnabled = await featureEnabled(c.env, "security_service_enabled");

  const service = await c.env.DB.prepare(
    `SELECT id, requires_regulatory_approval FROM services
      WHERE slug = ? AND status = 'active' AND (requires_regulatory_approval = 0 OR ? = 1)`,
  )
    .bind(input.service_slug, securityEnabled ? 1 : 0)
    .first<{ id: string; requires_regulatory_approval: number }>();
  if (!service) {
    return c.json(
      { error: "service_unavailable", message: "Cette prestation n'est pas ouverte à la demande en ligne." },
      409,
    );
  }

  const phone = input.contact_phone.replace(/\s+/g, "");
  const existingClient = await c.env.DB.prepare(
    "SELECT id FROM clients WHERE phone = ? ORDER BY created_at LIMIT 1",
  )
    .bind(phone)
    .first<{ id: string }>();

  let clientId = existingClient?.id ?? null;
  let beneficiaryId: string | null = null;

  if (!clientId) {
    clientId = newId("cli");
    await c.env.DB.prepare(
      `INSERT INTO clients (id, reference, kind, full_name, phone, email, address_line, locality_id, status, created_at, updated_at)
       VALUES (?, ?, 'individual', ?, ?, ?, ?, ?, 'active', ?, ?)`,
    )
      .bind(
        clientId,
        newReference("client"),
        input.contact_name,
        phone,
        input.contact_email || null,
        input.address_line ?? null,
        input.locality_id ?? null,
        nowIso(),
        nowIso(),
      )
      .run();
  }

  if (input.beneficiary_name) {
    beneficiaryId = newId("ben");
    await c.env.DB.prepare(
      `INSERT INTO beneficiaries (id, reference, client_id, full_name, address_line, locality_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    )
      .bind(
        beneficiaryId,
        newReference("beneficiary"),
        clientId,
        input.beneficiary_name,
        input.address_line ?? null,
        input.locality_id ?? null,
        nowIso(),
        nowIso(),
      )
      .run();
  }

  const requestId = newId("req");
  const reference = newReference("request");
  await c.env.DB.prepare(
    `INSERT INTO service_requests (
       id, reference, client_id, beneficiary_id, service_id, contact_name, contact_phone,
       contact_email, locality_id, address_line, preferred_start_at, frequency, duration_minutes,
       details, source, status, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'web', 'submitted', ?, ?)`,
  )
    .bind(
      requestId,
      reference,
      clientId,
      beneficiaryId,
      service.id,
      input.contact_name,
      phone,
      input.contact_email || null,
      input.locality_id ?? null,
      input.address_line ?? null,
      input.preferred_start_at || null,
      input.frequency ?? null,
      input.duration_minutes ?? null,
      input.details ?? null,
      nowIso(),
      nowIso(),
    )
    .run();

  await notifyPermission(c.env, "requests.review", {
    type: "request.created",
    title: "Nouvelle demande reçue",
    body: `Demande ${reference} — ${input.contact_name}`,
    data: { request_id: requestId, reference },
  });

  await audit(c, {
    action: "public_request.created",
    entityType: "service_request",
    entityId: requestId,
    metadata: { reference, service_id: service.id },
  });

  return c.json({ reference, request_id: requestId, status: "submitted" }, 201);
});

router.get("/stats", async (c) => {
  const regions = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM regions WHERE is_active = 1")
    .first<{ n: number }>();
  const categories = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM service_categories WHERE status = 'active'",
  ).first<{ n: number }>();
  return c.json({
    regions: regions?.n ?? 0,
    categories: categories?.n ?? 0,
  });
});

export default router;
