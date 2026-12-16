import { Hono } from "hono";
import type { AppEnv } from "../env";
import { featureEnabled, loadSettings } from "../lib/settings";

const router = new Hono<AppEnv>();

router.get("/config", async (c) => {
  const settings = await loadSettings(c.env);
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
      catalogue_published: cataloguePublished,
    },
    notifications: {
      email: settings.notifications_email_enabled === "true",
      web_push: settings.notifications_web_push_enabled === "true",
    },
    currency: settings.finance_currency || "XOF",
  });
});

router.get("/catalog", async (c) => {
  const published = await featureEnabled(c.env, "catalogue_published");
  if (!published) return c.json({ categories: [] });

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
      ORDER BY s.sort_order, s.name`,
  ).all<Record<string, unknown>>();

  // Une catégorie sans prestation active n'est pas exposée.
  const visible = (categories.results ?? [])
    .map((category) => ({
      ...category,
      services: (services.results ?? []).filter((s) => s.category_id === category.id),
    }))
    .filter((category) => category.services.length > 0);

  return c.json({ categories: visible });
});

router.get("/catalog/:slug", async (c) => {
  const slug = c.req.param("slug");
  const service = await c.env.DB.prepare(
    `SELECT s.*, cat.name AS category_name, cat.slug AS category_slug, cat.description AS category_description
       FROM services s JOIN service_categories cat ON cat.id = s.category_id
      WHERE s.slug = ? AND s.status = 'active'`,
  )
    .bind(slug)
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

/**
 * La création d'une demande n'est plus possible sans compte : elle passe par `POST /api/requests`,
 * qui rattache la demande au client authentifié. Cette réponse explicite évite un 404 ambigu.
 */
router.post("/requests", (c) =>
  c.json(
    {
      error: "authentication_required",
      message:
        "La création d'une demande nécessite un compte client. Connectez-vous ou créez votre compte pour continuer.",
    },
    401,
  ),
);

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
