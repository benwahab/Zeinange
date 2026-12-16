import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, AuthContext } from "../env";
import { requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { conflict, forbidden, notFound, nowIso, pagination } from "../lib/http";
import { generateTemporaryPassword, hashPassword } from "../lib/crypto";
import { newId } from "../lib/ids";
import { applyUpdate } from "../lib/update";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

function workerScope(auth: AuthContext, alias = "u"): { clause: string; params: unknown[] } {
  if (auth.user.data_scope === "all") return { clause: "1 = 1", params: [] };
  if (auth.user.data_scope === "agency") {
    return { clause: `${alias}.agency_id = ?`, params: [auth.user.agency_id] };
  }
  return { clause: `${alias}.id = ?`, params: [auth.user.id] };
}

router.get("/workers", async (c) => {
  const auth = requirePermission(c, "workers.read");
  const scope = workerScope(auth, "u");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const status = c.req.query("status") ?? null;
  const kind = c.req.query("kind") ?? null;

  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.worker_kind, u.agency_id,
            wp.id AS profile_id, wp.status AS verification_status, wp.headline, wp.skills,
            wp.qualifications, wp.experience_years, wp.verified_at, a.name AS agency_name,
            (SELECT COUNT(*) FROM assignments x WHERE x.worker_user_id = u.id AND x.status IN ('proposed','accepted')) AS active_missions
       FROM users u
       LEFT JOIN worker_profiles wp ON wp.user_id = u.id
       LEFT JOIN agencies a ON a.id = u.agency_id
      WHERE u.worker_kind IS NOT NULL AND ${scope.clause}
        AND (? IS NULL OR wp.status = ?) AND (? IS NULL OR u.worker_kind = ?)
      ORDER BY u.full_name LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, status, status, kind, kind, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM users u LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      WHERE u.worker_kind IS NOT NULL AND ${scope.clause}
        AND (? IS NULL OR wp.status = ?) AND (? IS NULL OR u.worker_kind = ?)`,
  )
    .bind(...scope.params, status, status, kind, kind)
    .first<{ n: number }>();

  return c.json({ items: rows.results ?? [], page, pageSize, total: total?.n ?? 0 });
});

const workerSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30).optional(),
  worker_kind: z.enum(["employee", "independent"]),
  agency_id: z.string().trim().optional(),
  headline: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(2000).optional(),
  skills: z.string().trim().max(1000).optional(),
  qualifications: z.string().trim().max(1000).optional(),
  experience_years: z.coerce.number().int().min(0).max(70).optional(),
  service_areas: z.string().trim().max(500).optional(),
  max_weekly_hours: z.coerce.number().int().min(0).max(168).optional(),
});

router.post("/workers", async (c) => {
  const auth = requirePermission(c, "workers.write");
  const input = await parseBody(c, workerSchema);

  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(input.email).first();
  if (existing) throw conflict("Un compte utilise déjà cette adresse e-mail.");

  const role = await c.env.DB.prepare("SELECT id FROM roles WHERE code = ?")
    .bind(input.worker_kind)
    .first<{ id: string }>();
  if (!role) throw notFound("Rôle intervenant introuvable.");

  const temporaryPassword = generateTemporaryPassword();
  const userId = newId("usr");
  const profileId = newId("wrk");

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id, email, phone, password_hash, full_name, role_id, agency_id, worker_kind, status,
         must_change_password, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, ?)`,
    ).bind(
      userId,
      input.email,
      input.phone ?? null,
      await hashPassword(temporaryPassword, c.env.AUTH_PEPPER ?? ""),
      input.full_name,
      role.id,
      input.agency_id ?? auth.user.agency_id,
      input.worker_kind,
      nowIso(),
      nowIso(),
    ),
    c.env.DB.prepare(
      `INSERT INTO worker_profiles (id, user_id, worker_kind, headline, bio, skills, qualifications,
         experience_years, service_areas, max_weekly_hours, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ).bind(
      profileId,
      userId,
      input.worker_kind,
      input.headline ?? null,
      input.bio ?? null,
      input.skills ?? null,
      input.qualifications ?? null,
      input.experience_years ?? null,
      input.service_areas ?? null,
      input.max_weekly_hours ?? null,
      nowIso(),
      nowIso(),
    ),
  ]);

  await audit(c, {
    action: "worker.created",
    entityType: "user",
    entityId: userId,
    metadata: { worker_kind: input.worker_kind, profile_id: profileId },
  });

  return c.json(
    {
      id: userId,
      profile_id: profileId,
      // Affiché une seule fois : à transmettre par un canal sécurisé.
      temporary_password: temporaryPassword,
      must_change_password: true,
    },
    201,
  );
});

router.get("/workers/:id", async (c) => {
  const auth = requirePermission(c, "workers.read");
  const scope = workerScope(auth, "u");
  const worker = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.worker_kind, u.agency_id, u.created_at,
            wp.id AS profile_id, wp.headline, wp.bio, wp.skills, wp.qualifications, wp.experience_years,
            wp.service_areas, wp.max_weekly_hours, wp.status AS verification_status, wp.verified_at,
            wp.rejection_reason, a.name AS agency_name
       FROM users u
       LEFT JOIN worker_profiles wp ON wp.user_id = u.id
       LEFT JOIN agencies a ON a.id = u.agency_id
      WHERE u.id = ? AND u.worker_kind IS NOT NULL AND ${scope.clause}`,
  )
    .bind(c.req.param("id"), ...scope.params)
    .first<Record<string, unknown>>();
  if (!worker) throw notFound("Intervenant introuvable.");

  const availability = await c.env.DB.prepare(
    "SELECT id, weekday, start_time, end_time FROM worker_availability WHERE worker_user_id = ? ORDER BY weekday, start_time",
  )
    .bind(worker.id as string)
    .all<Record<string, unknown>>();

  const absences = await c.env.DB.prepare(
    `SELECT id, start_date, end_date, reason, status FROM worker_absences
      WHERE worker_user_id = ? ORDER BY start_date DESC LIMIT 20`,
  )
    .bind(worker.id as string)
    .all<Record<string, unknown>>();

  const assignments = await c.env.DB.prepare(
    `SELECT a.id, a.status, b.reference, b.scheduled_start_at, s.name AS service_name
       FROM assignments a JOIN bookings b ON b.id = a.booking_id JOIN services s ON s.id = b.service_id
      WHERE a.worker_user_id = ? ORDER BY b.scheduled_start_at DESC LIMIT 20`,
  )
    .bind(worker.id as string)
    .all<Record<string, unknown>>();

  return c.json({
    worker,
    availability: availability.results ?? [],
    absences: absences.results ?? [],
    assignments: assignments.results ?? [],
  });
});

const updateSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  agency_id: z.string().trim().optional(),
  headline: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(2000).optional(),
  skills: z.string().trim().max(1000).optional(),
  qualifications: z.string().trim().max(1000).optional(),
  experience_years: z.coerce.number().int().min(0).max(70).optional(),
  service_areas: z.string().trim().max(500).optional(),
  max_weekly_hours: z.coerce.number().int().min(0).max(168).optional(),
});

router.patch("/workers/:id", async (c) => {
  const auth = requirePermission(c, "workers.write");
  const scope = workerScope(auth, "u");
  const id = c.req.param("id");

  const target = await c.env.DB.prepare(
    `SELECT u.id FROM users u WHERE u.id = ? AND u.worker_kind IS NOT NULL AND ${scope.clause}`,
  )
    .bind(id, ...scope.params)
    .first();
  if (!target) throw notFound("Intervenant introuvable.");

  const input = await parseBody(c, updateSchema);

  const updated = await applyUpdate(
    c.env,
    "worker_profiles",
    id,
    {
      headline: input.headline,
      bio: input.bio,
      skills: input.skills,
      qualifications: input.qualifications,
      experience_years: input.experience_years,
      service_areas: input.service_areas,
      max_weekly_hours: input.max_weekly_hours,
    },
    { where: "user_id = ?" },
  );
  if (!updated) throw notFound("Profil intervenant introuvable.");

  if (input.full_name || input.phone || input.agency_id) {
    await applyUpdate(c.env, "users", id, {
      full_name: input.full_name,
      phone: input.phone,
      agency_id: input.agency_id,
    });
  }

  await audit(c, { action: "worker.updated", entityType: "user", entityId: id });
  return c.json({ ok: true });
});

router.post("/workers/:id/verify", async (c) => {
  const auth = requirePermission(c, "workers.verify");
  const input = await parseBody(
    c,
    z.object({
      status: z.enum(["verified", "rejected", "suspended", "pending"]),
      reason: z.string().trim().max(500).optional(),
    }),
  );
  if (input.status === "rejected" && !input.reason) {
    throw conflict("Un motif est requis pour refuser un profil.");
  }

  const updated = await applyUpdate(
    c.env,
    "worker_profiles",
    c.req.param("id"),
    {
      status: input.status,
      verified_at: input.status === "verified" ? nowIso() : null,
      verified_by: input.status === "verified" ? auth.user.id : null,
      rejection_reason: input.status === "rejected" ? (input.reason ?? null) : null,
    },
    { where: "user_id = ?" },
  );
  if (!updated) throw notFound("Profil intervenant introuvable.");

  await audit(c, {
    action: "worker.verification_changed",
    entityType: "user",
    entityId: c.req.param("id"),
    metadata: { status: input.status, reason: input.reason ?? null },
  });
  return c.json({ ok: true });
});

router.get("/workers/:id/availability", async (c) => {
  const auth = requirePermission(c, "workers.read");
  if (auth.user.data_scope === "own" && auth.user.id !== c.req.param("id")) {
    throw forbidden("Vous ne pouvez consulter que vos propres disponibilités.");
  }
  const rows = await c.env.DB.prepare(
    `SELECT id, weekday, start_time, end_time FROM worker_availability
      WHERE worker_user_id = ? ORDER BY weekday, start_time`,
  )
    .bind(c.req.param("id"))
    .all<Record<string, unknown>>();
  return c.json({ items: rows.results ?? [] });
});

const availabilitySchema = z.object({
  slots: z
    .array(
      z.object({
        weekday: z.coerce.number().int().min(0).max(6),
        start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      }),
    )
    .max(50),
});

router.put("/workers/:id/availability", async (c) => {
  const auth = c.get("auth");
  if (!auth) throw forbidden("Authentification requise.");
  const isSelf = auth.user.id === c.req.param("id");
  if (!isSelf && !auth.permissions.has("workers.write")) {
    throw forbidden("Permission requise : workers.write.");
  }
  const input = await parseBody(c, availabilitySchema);

  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM worker_availability WHERE worker_user_id = ?").bind(c.req.param("id")),
    ...input.slots.map((slot) =>
      c.env.DB.prepare(
        `INSERT INTO worker_availability (id, worker_user_id, weekday, start_time, end_time, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(newId("avl"), c.req.param("id"), slot.weekday, slot.start_time, slot.end_time, nowIso()),
    ),
  ]);

  await audit(c, {
    action: "worker.availability_updated",
    entityType: "user",
    entityId: c.req.param("id"),
    metadata: { slots: input.slots.length },
  });
  return c.json({ ok: true, slots: input.slots.length });
});

router.get("/workers/:id/absences", async (c) => {
  const auth = c.get("auth");
  if (!auth) throw forbidden("Authentification requise.");
  if (auth.user.data_scope === "own" && auth.user.id !== c.req.param("id")) {
    throw forbidden("Vous ne pouvez consulter que vos propres absences.");
  }
  const rows = await c.env.DB.prepare(
    `SELECT id, start_date, end_date, reason, status, created_at FROM worker_absences
      WHERE worker_user_id = ? ORDER BY start_date DESC`,
  )
    .bind(c.req.param("id"))
    .all<Record<string, unknown>>();
  return c.json({ items: rows.results ?? [] });
});

router.post("/workers/:id/absences", async (c) => {
  const auth = c.get("auth");
  if (!auth) throw forbidden("Authentification requise.");
  const isSelf = auth.user.id === c.req.param("id");
  if (!isSelf && !auth.permissions.has("workers.write")) throw forbidden("Accès refusé.");

  const input = await parseBody(
    c,
    z.object({
      start_date: z.string().trim().min(4).max(20),
      end_date: z.string().trim().min(4).max(20),
      reason: z.string().trim().max(500).optional(),
    }),
  );
  if (input.end_date < input.start_date) throw conflict("La date de fin précède la date de début.");

  const id = newId("abs");
  await c.env.DB.prepare(
    `INSERT INTO worker_absences (id, worker_user_id, start_date, end_date, reason, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
  )
    .bind(id, c.req.param("id"), input.start_date, input.end_date, input.reason ?? null, nowIso())
    .run();

  await audit(c, { action: "worker.absence_requested", entityType: "user", entityId: c.req.param("id") });
  return c.json({ id }, 201);
});

router.patch("/absences/:id", async (c) => {
  const auth = requirePermission(c, "workers.write");
  const input = await parseBody(c, z.object({ status: z.enum(["approved", "rejected"]) }));

  const updated = await applyUpdate(
    c.env,
    "worker_absences",
    c.req.param("id"),
    { status: input.status, decided_by: auth.user.id, decided_at: nowIso() },
    { timestampColumn: null },
  );
  if (!updated) throw notFound("Absence introuvable.");

  await audit(c, {
    action: "worker.absence_decided",
    entityType: "absence",
    entityId: c.req.param("id"),
    metadata: { status: input.status },
  });
  return c.json({ ok: true });
});

export default router;
