import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { conflict, notFound, nowIso } from "../lib/http";
import { newId } from "../lib/ids";
import { applyUpdate } from "../lib/update";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

router.get("/catalog/categories", async (c) => {
  requirePermission(c, "catalog.read");
  const rows = await c.env.DB.prepare(
    `SELECT cat.*, (SELECT COUNT(*) FROM services s WHERE s.category_id = cat.id) AS services_count
       FROM service_categories cat ORDER BY cat.sort_order, cat.name`,
  ).all<Record<string, unknown>>();
  return c.json({ items: rows.results ?? [] });
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  icon: z.string().trim().max(40).optional(),
  sort_order: z.coerce.number().int().min(0).max(999).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  requires_regulatory_approval: z.boolean().optional(),
});

router.post("/catalog/categories", async (c) => {
  const auth = requirePermission(c, "catalog.write");
  const input = await parseBody(c, categorySchema);
  const id = newId("cat");
  const slug = slugify(input.name);
  const exists = await c.env.DB.prepare("SELECT id FROM service_categories WHERE slug = ?")
    .bind(slug)
    .first();
  if (exists) throw conflict("Une catégorie porte déjà ce nom.");
  await c.env.DB.prepare(
    `INSERT INTO service_categories (id, code, name, slug, description, icon, sort_order, status, requires_regulatory_approval, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      slug.replace(/-/g, "_"),
      input.name,
      slug,
      input.description ?? null,
      input.icon ?? null,
      input.sort_order ?? 100,
      input.status ?? "active",
      input.requires_regulatory_approval ? 1 : 0,
      nowIso(),
      nowIso(),
    )
    .run();
  await audit(c, {
    action: "catalog.category_created",
    entityType: "service_category",
    entityId: id,
    metadata: { actor: auth.user.id, name: input.name },
  });
  return c.json({ id }, 201);
});

router.patch("/catalog/categories/:id", async (c) => {
  requirePermission(c, "catalog.write");
  const input = await parseBody(c, categorySchema.partial());
  const id = c.req.param("id");
  const updated = await applyUpdate(c.env, "service_categories", id, {
    name: input.name,
    description: input.description,
    icon: input.icon,
    sort_order: input.sort_order,
    status: input.status,
    requires_regulatory_approval:
      input.requires_regulatory_approval === undefined
        ? undefined
        : input.requires_regulatory_approval
          ? 1
          : 0,
  });
  if (!updated) throw notFound("Catégorie introuvable.");
  await audit(c, { action: "catalog.category_updated", entityType: "service_category", entityId: id });
  return c.json({ ok: true });
});

router.get("/catalog/services", async (c) => {
  requirePermission(c, "catalog.read");
  const categoryId = c.req.query("category_id");
  const rows = await c.env.DB.prepare(
    `SELECT s.*, cat.name AS category_name
       FROM services s JOIN service_categories cat ON cat.id = s.category_id
      WHERE (? IS NULL OR s.category_id = ?)
      ORDER BY s.sort_order, s.name`,
  )
    .bind(categoryId ?? null, categoryId ?? null)
    .all<Record<string, unknown>>();
  return c.json({ items: rows.results ?? [] });
});

const serviceSchema = z.object({
  category_id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(160),
  summary: z.string().trim().max(300).optional(),
  description: z.string().trim().max(4000).optional(),
  price_mode: z.enum(["on_quote", "fixed"]).optional(),
  price_amount: z.coerce.number().int().min(0).nullable().optional(),
  duration_minutes: z.coerce.number().int().min(0).max(1440).nullable().optional(),
  coverage_notes: z.string().trim().max(1000).optional(),
  requirements: z.string().trim().max(2000).optional(),
  conditions: z.string().trim().max(2000).optional(),
  status: z.enum(["draft", "active", "inactive"]).optional(),
  requires_regulatory_approval: z.boolean().optional(),
  sort_order: z.coerce.number().int().min(0).max(999).optional(),
});

router.post("/catalog/services", async (c) => {
  requirePermission(c, "catalog.write");
  const input = await parseBody(c, serviceSchema);
  const category = await c.env.DB.prepare("SELECT id FROM service_categories WHERE id = ?")
    .bind(input.category_id)
    .first();
  if (!category) throw notFound("Catégorie introuvable.");

  const id = newId("svc");
  const slug = slugify(input.name);
  const exists = await c.env.DB.prepare("SELECT id FROM services WHERE slug = ?").bind(slug).first();
  if (exists) throw conflict("Une prestation porte déjà ce nom.");

  await c.env.DB.prepare(
    `INSERT INTO services (id, category_id, code, name, slug, summary, description, price_mode, price_amount,
       currency, duration_minutes, coverage_notes, requirements, conditions, status, requires_regulatory_approval, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'XOF', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      input.category_id,
      `ZEI-${slug.slice(0, 8).toUpperCase()}`,
      input.name,
      slug,
      input.summary ?? null,
      input.description ?? null,
      input.price_mode ?? "on_quote",
      input.price_mode === "fixed" ? (input.price_amount ?? null) : null,
      input.duration_minutes ?? null,
      input.coverage_notes ?? null,
      input.requirements ?? null,
      input.conditions ?? null,
      input.status ?? "draft",
      input.requires_regulatory_approval ? 1 : 0,
      input.sort_order ?? 100,
      nowIso(),
      nowIso(),
    )
    .run();

  await audit(c, {
    action: "catalog.service_created",
    entityType: "service",
    entityId: id,
    metadata: { name: input.name },
  });
  return c.json({ id, slug }, 201);
});

router.patch("/catalog/services/:id", async (c) => {
  requirePermission(c, "catalog.write");
  const input = await parseBody(c, serviceSchema.partial());
  const id = c.req.param("id");
  const updated = await applyUpdate(c.env, "services", id, {
    category_id: input.category_id,
    name: input.name,
    summary: input.summary,
    description: input.description,
    price_mode: input.price_mode,
    price_amount: input.price_mode === "on_quote" ? null : input.price_amount,
    duration_minutes: input.duration_minutes,
    coverage_notes: input.coverage_notes,
    requirements: input.requirements,
    conditions: input.conditions,
    status: input.status,
    requires_regulatory_approval:
      input.requires_regulatory_approval === undefined
        ? undefined
        : input.requires_regulatory_approval
          ? 1
          : 0,
    sort_order: input.sort_order,
  });
  if (!updated) throw notFound("Prestation introuvable.");
  await audit(c, { action: "catalog.service_updated", entityType: "service", entityId: id });
  return c.json({ ok: true });
});

export default router;
