import type { Context } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import type { AppEnv, AuthContext, AuthUser, Env } from "../env";
import { nowIso } from "./http";
import { newId } from "./ids";
import { randomToken, sha256Hex } from "./crypto";

export const SESSION_COOKIE = "zei_session";
export const CSRF_COOKIE = "zei_csrf";
export const CSRF_HEADER = "x-csrf-token";

interface SessionRow {
  session_id: string;
  csrf_hash: string;
  expires_at: string;
  revoked_at: string | null;
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role_id: string;
  role_code: string;
  role_name: string;
  data_scope: AuthUser["data_scope"];
  agency_id: string | null;
  worker_kind: AuthUser["worker_kind"];
  status: string;
  must_change_password: number;
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

function readBearer(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ? match[1].trim() : null;
}

/**
 * Vrai pour un client natif Capacitor : requête d'une origine explicitement autorisée,
 * distincte de l'origine du Worker (la PWA reste en même origine).
 */
export function isCrossOriginClient(c: Context<AppEnv>): boolean {
  const origin = c.req.header("origin");
  if (!origin) return false;
  if (origin === new URL(c.req.url).origin) return false;
  const allowed = (c.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return allowed.includes(origin);
}

export async function authenticate(
  request: Request,
  env: Env,
): Promise<AuthContext | null> {
  // Les applications natives s'authentifient par jeton (pas de cookie ambiant).
  const token =
    readBearer(request.headers.get("authorization")) ??
    readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  if (!token) return null;

  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT s.id AS session_id, s.csrf_hash, s.expires_at, s.revoked_at,
            u.id, u.email, u.full_name, u.phone, u.role_id, u.agency_id, u.worker_kind,
            u.status, u.must_change_password,
            r.code AS role_code, r.name AS role_name, r.data_scope
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN roles r ON r.id = u.role_id
      WHERE s.token_hash = ?`,
  )
    .bind(tokenHash)
    .first<SessionRow>();

  if (!row) return null;
  if (row.revoked_at) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  if (row.status !== "active") return null;

  const perms = await env.DB.prepare(
    "SELECT permission_code FROM role_permissions WHERE role_id = ?",
  )
    .bind(row.role_id)
    .all<{ permission_code: string }>();

  const user: AuthUser = {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    phone: row.phone,
    role_id: row.role_id,
    role_code: row.role_code,
    role_name: row.role_name,
    data_scope: row.data_scope,
    agency_id: row.agency_id,
    worker_kind: row.worker_kind,
    status: row.status,
    must_change_password: row.must_change_password === 1,
  };

  return {
    session_id: row.session_id,
    user,
    permissions: new Set((perms.results ?? []).map((p) => p.permission_code)),
  };
}

export async function createSession(
  env: Env,
  userId: string,
  request: Request,
): Promise<{ token: string; csrfToken: string; expiresAt: string }> {
  const token = randomToken(32);
  const csrfToken = randomToken(24);
  const ttlDays = Number.parseInt(env.SESSION_TTL_DAYS ?? "14", 10) || 14;
  const expiresAt = new Date(Date.now() + ttlDays * 86_400_000).toISOString();

  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, csrf_hash, expires_at, created_at, last_seen_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      newId("ses"),
      userId,
      await sha256Hex(token),
      await sha256Hex(csrfToken),
      expiresAt,
      nowIso(),
      nowIso(),
      request.headers.get("cf-connecting-ip") ?? null,
      (request.headers.get("user-agent") ?? "").slice(0, 300) || null,
    )
    .run();

  return { token, csrfToken, expiresAt };
}

export function applySessionCookies(
  c: Context<AppEnv>,
  token: string,
  csrfToken: string,
  expiresAt: string,
): void {
  const secure = new URL(c.req.url).protocol === "https:";
  const maxAge = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  // Un client natif Capacitor appelle l'API en origine croisée : SameSite=None requis.
  const sameSite: "Lax" | "None" = isCrossOriginClient(c) ? "None" : "Lax";
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite,
    path: "/",
    maxAge,
  });
  setCookie(c, CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    secure,
    sameSite,
    path: "/",
    maxAge,
  });
}

export function clearSessionCookies(c: Context<AppEnv>): void {
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  deleteCookie(c, CSRF_COOKIE, { path: "/" });
}

export async function revokeSession(env: Env, sessionId: string): Promise<void> {
  await env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL")
    .bind(nowIso(), sessionId)
    .run();
}

export async function revokeUserSessions(
  env: Env,
  userId: string,
  exceptSessionId?: string,
): Promise<void> {
  await env.DB.prepare(
    "UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND id <> ?",
  )
    .bind(nowIso(), userId, exceptSessionId ?? "")
    .run();
}

/** Les clients natifs s'authentifient par jeton : aucune protection CSRF nécessaire. */
export function requiresCsrf(c: Context<AppEnv>): boolean {
  return !c.req.header("authorization")?.startsWith("Bearer ");
}

export async function verifyCsrf(c: Context<AppEnv>): Promise<boolean> {
  const auth = c.get("auth");
  if (!auth) return false;
  const header = c.req.header(CSRF_HEADER);
  if (!header) return false;
  const row = await c.env.DB.prepare("SELECT csrf_hash FROM sessions WHERE id = ?")
    .bind(auth.session_id)
    .first<{ csrf_hash: string }>();
  if (!row) return false;
  return (await sha256Hex(header)) === row.csrf_hash;
}
