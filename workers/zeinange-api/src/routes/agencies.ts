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

router.get("/agencies", async (c) => {
  const auth = requirePermission(c, "agencies.read");
  const all = auth.user.data_scope === "all";

  const rows = await c.env.DB.prepare(
    `SELECT a.*, r.name AS region_name, l.name AS locality_name,
            (SELECT COUNT(*) FROM users u WHERE u.agency_id = a.id) AS users_count,
            (SELECT COUNT(*) FROM bookings b WHERE b.agency_id = a.id) AS bookings_count
       FROM agencies a
       JOIN regions r ON r.id = a.region_id
       LEFT JOIN localities l ON l.id = a.locality_id
      WHERE (? = 1 OR a.id = ?)
      ORDER BY a.name`,
  )
    .bind(all ? 1 : 0, auth.user.agency_id)
    .all<Record<string, unknown>>();

  return c.json({ items: rows.results ?? [] });
});

const agencySchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  region_id: z.string().trim().min(1),
  locality_id: z.string().trim().optional(),
  address_line: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.union([z.string().trim().email(), z.literal("")]).optional(),
  manager_user_id: z.string().trim().optional(),
  status: z.enum(["active", "suspended", "closed"]).optional(),
});

router.post("/agencies", async (c) => {
  requirePermission(c, "agencies.write");
  const input = await parseBody(c, agencySchema);

  const existing = await c.env.DB.prepare("SELECT id FROM agencies WHERE code = ?")
    .bind(input.code.toUpperCase())
    .first();
  if (existing) throw conflict("Ce code d'agence existe déjà.");

  const region = await c.env.DB.prepare("SELECT id FROM regions WHERE id = ?")
    .bind(input.region_id)
    .first();
  if (!region) throw notFound("Région introuvable.");

  const id = newId("agy");
  await c.env.DB.prepare(
    `INSERT INTO agencies (id, code, name, region_id, locality_id, address_line, phone, email, manager_user_id,
       status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      input.code.toUpperCase(),
      input.name,
      input.region_id,
      input.locality_id ?? null,
      input.address_line ?? null,
      input.phone ?? null,
      input.email || null,
      input.manager_user_id ?? null,
      input.status ?? "active",
      nowIso(),
      nowIso(),
    )
    .run();

  await audit(c, { action: "agency.created", entityType: "agency", entityId: id, metadata: { code: input.code } });
  return c.json({ id }, 201);
});

router.patch("/agencies/:id", async (c) => {
  requirePermission(c, "agencies.write");
  const input = await parseBody(c, agencySchema.partial());

  const updated = await applyUpdate(c.env, "agencies", c.req.param("id"), {
    name: input.name,
    region_id: input.region_id,
    locality_id: input.locality_id,
    address_line: input.address_line,
    phone: input.phone,
    email: input.email || undefined,
    manager_user_id: input.manager_user_id,
    status: input.status,
  });
  if (!updated) throw notFound("Agence introuvable.");

  await audit(c, { action: "agency.updated", entityType: "agency", entityId: c.req.param("id") });
  return c.json({ ok: true });
});

router.get("/regions", async (c) => {
  requirePermission(c, "agencies.read");
  const rows = await c.env.DB.prepare("SELECT id, code, name, is_active FROM regions ORDER BY name")
    .all<Record<string, unknown>>();
  return c.json({ items: rows.results ?? [] });
});

router.get("/localities", async (c) => {
  requirePermission(c, "agencies.read");
  const regionId = c.req.query("region_id") ?? null;
  const rows = await c.env.DB.prepare(
    "SELECT id, region_id, name, kind FROM localities WHERE (? IS NULL OR region_id = ?) ORDER BY name",
  )
    .bind(regionId, regionId)
    .all<Record<string, unknown>>();
  return c.json({ items: rows.results ?? [] });
});

router.post("/localities", async (c) => {
  requirePermission(c, "agencies.write");
  const input = await parseBody(
    c,
    z.object({
      region_id: z.string().trim().min(1),
      name: z.string().trim().min(2).max(120),
      kind: z.string().trim().max(40).optional(),
    }),
  );

  const region = await c.env.DB.prepare("SELECT id FROM regions WHERE id = ?")
    .bind(input.region_id)
    .first();
  if (!region) throw notFound("Région introuvable.");

  const id = newId("loc");
  try {
    await c.env.DB.prepare(
      "INSERT INTO localities (id, region_id, name, kind, created_at) VALUES (?, ?, ?, ?, ?)",
    )
      .bind(id, input.region_id, input.name, input.kind ?? "commune", nowIso())
      .run();
  } catch {
    throw conflict("Cette localité existe déjà dans la région.");
  }

  await audit(c, { action: "locality.created", entityType: "locality", entityId: id });
  return c.json({ id }, 201);
});

export default router;
