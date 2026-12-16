import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, AuthContext } from "../env";
import { requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { checkPasswordStrength, generateTemporaryPassword, hashPassword } from "../lib/crypto";
import { conflict, forbidden, notFound, nowIso, pagination } from "../lib/http";
import { newId } from "../lib/ids";
import { revokeUserSessions } from "../lib/session";
import { applyUpdate } from "../lib/update";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

function userScope(auth: AuthContext, alias = "u"): { clause: string; params: unknown[] } {
  if (auth.user.data_scope === "all") return { clause: "1 = 1", params: [] };
  if (auth.user.data_scope === "agency") {
    return { clause: `${alias}.agency_id = ?`, params: [auth.user.agency_id] };
  }
  return { clause: `${alias}.id = ?`, params: [auth.user.id] };
}

router.get("/users", async (c) => {
  const auth = requirePermission(c, "users.read");
  const scope = userScope(auth, "u");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const roleCode = c.req.query("role") ?? null;
  const search = c.req.query("q") ? `%${c.req.query("q")}%` : null;

  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.worker_kind, u.agency_id, u.last_login_at,
            u.created_at, r.code AS role_code, r.name AS role_name, a.name AS agency_name
       FROM users u JOIN roles r ON r.id = u.role_id
       LEFT JOIN agencies a ON a.id = u.agency_id
      WHERE ${scope.clause} AND (? IS NULL OR r.code = ?)
        AND (? IS NULL OR u.full_name LIKE ? OR u.email LIKE ?)
      ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, roleCode, roleCode, search, search, search, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM users u JOIN roles r ON r.id = u.role_id
      WHERE ${scope.clause} AND (? IS NULL OR r.code = ?)
        AND (? IS NULL OR u.full_name LIKE ? OR u.email LIKE ?)`,
  )
    .bind(...scope.params, roleCode, roleCode, search, search, search)
    .first<{ n: number }>();

  return c.json({ items: rows.results ?? [], page, pageSize, total: total?.n ?? 0 });
});

const createSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30).optional(),
  role_code: z.enum(["direction", "admin", "agency_manager", "employee", "independent", "client", "super_admin"]),
  agency_id: z.string().trim().optional(),
  password: z.string().min(1).max(200).optional(),
});

router.post("/users", async (c) => {
  const auth = requirePermission(c, "users.write");
  const input = await parseBody(c, createSchema);

  if (input.role_code === "super_admin" && auth.user.role_code !== "super_admin") {
    throw forbidden("Seul un super administrateur peut créer un super administrateur.");
  }
  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(input.email).first();
  if (existing) throw conflict("Un compte utilise déjà cette adresse e-mail.");

  const role = await c.env.DB.prepare("SELECT id FROM roles WHERE code = ?")
    .bind(input.role_code)
    .first<{ id: string }>();
  if (!role) throw notFound("Rôle introuvable.");

  const temporaryPassword = input.password ?? generateTemporaryPassword();
  if (input.password) {
    const strength = checkPasswordStrength(input.password);
    if (!strength.ok) throw conflict(strength.reason ?? "Mot de passe trop faible.");
  }

  const userId = newId("usr");
  const workerKind = ["employee", "independent"].includes(input.role_code)
    ? (input.role_code as "employee" | "independent")
    : null;

  const statements: D1PreparedStatement[] = [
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
      input.agency_id ?? null,
      workerKind,
      nowIso(),
      nowIso(),
    ),
  ];

  if (workerKind) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO worker_profiles (id, user_id, worker_kind, status, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', ?, ?)`,
      ).bind(newId("wrk"), userId, workerKind, nowIso(), nowIso()),
    );
  }

  await c.env.DB.batch(statements);
  await audit(c, {
    action: "user.created",
    entityType: "user",
    entityId: userId,
    metadata: { role_code: input.role_code },
  });

  return c.json(
    {
      id: userId,
      temporary_password: input.password ? undefined : temporaryPassword,
      must_change_password: true,
    },
    201,
  );
});

const updateSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  role_code: z.enum(["direction", "admin", "agency_manager", "employee", "independent", "client"]).optional(),
  agency_id: z.string().trim().nullable().optional(),
  status: z.enum(["active", "suspended", "disabled"]).optional(),
});

router.patch("/users/:id", async (c) => {
  const auth = requirePermission(c, "users.write");
  const id = c.req.param("id");
  const input = await parseBody(c, updateSchema);

  const target = await c.env.DB.prepare(
    "SELECT u.id, r.code AS role_code FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?",
  )
    .bind(id)
    .first<{ id: string; role_code: string }>();
  if (!target) throw notFound("Utilisateur introuvable.");
  if (target.role_code === "super_admin" && auth.user.role_code !== "super_admin") {
    throw forbidden("Seul un super administrateur peut modifier ce compte.");
  }
  if (id === auth.user.id && input.status && input.status !== "active") {
    throw conflict("Vous ne pouvez pas désactiver votre propre compte.");
  }

  let roleId: string | undefined;
  if (input.role_code) {
    const role = await c.env.DB.prepare("SELECT id FROM roles WHERE code = ?")
      .bind(input.role_code)
      .first<{ id: string }>();
    if (!role) throw notFound("Rôle introuvable.");
    roleId = role.id;
  }

  await applyUpdate(c.env, "users", id, {
    full_name: input.full_name,
    phone: input.phone,
    role_id: roleId,
    agency_id: input.agency_id === undefined ? undefined : input.agency_id,
    status: input.status,
    worker_kind: input.role_code
      ? ["employee", "independent"].includes(input.role_code)
        ? input.role_code
        : null
      : undefined,
  });

  if (input.status && input.status !== "active") {
    await revokeUserSessions(c.env, id);
  }

  await audit(c, {
    action: "user.updated",
    entityType: "user",
    entityId: id,
    metadata: { status: input.status ?? null, role_code: input.role_code ?? null },
  });
  return c.json({ ok: true });
});

router.post("/users/:id/reset-password", async (c) => {
  const auth = requirePermission(c, "users.write");
  const id = c.req.param("id");

  const target = await c.env.DB.prepare(
    "SELECT u.id, r.code AS role_code FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?",
  )
    .bind(id)
    .first<{ id: string; role_code: string }>();
  if (!target) throw notFound("Utilisateur introuvable.");
  if (target.role_code === "super_admin" && auth.user.role_code !== "super_admin") {
    throw forbidden("Seul un super administrateur peut réinitialiser ce compte.");
  }

  const temporaryPassword = generateTemporaryPassword();
  await c.env.DB.prepare(
    "UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = ? WHERE id = ?",
  )
    .bind(await hashPassword(temporaryPassword, c.env.AUTH_PEPPER ?? ""), nowIso(), id)
    .run();
  await revokeUserSessions(c.env, id);

  await audit(c, { action: "user.password_reset", entityType: "user", entityId: id });
  return c.json({ temporary_password: temporaryPassword, must_change_password: true });
});

router.get("/roles", async (c) => {
  requirePermission(c, "users.read");
  const roles = await c.env.DB.prepare(
    "SELECT id, code, name, description, data_scope FROM roles ORDER BY name",
  ).all<Record<string, unknown>>();
  const perms = await c.env.DB.prepare("SELECT role_id, permission_code FROM role_permissions")
    .all<{ role_id: string; permission_code: string }>();

  return c.json({
    items: (roles.results ?? []).map((role) => ({
      ...role,
      permissions: (perms.results ?? [])
        .filter((permission) => permission.role_id === role.id)
        .map((permission) => permission.permission_code),
    })),
  });
});

export default router;
