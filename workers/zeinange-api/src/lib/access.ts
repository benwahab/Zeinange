import type { Context } from "hono";
import type { AppEnv, AuthContext, Env } from "../env";
import { forbidden, unauthorized } from "./http";

export function hasPermission(auth: AuthContext | null, permission: string): boolean {
  return !!auth && auth.permissions.has(permission);
}

export function requireAuth(c: Context<AppEnv>): AuthContext {
  const auth = c.get("auth");
  if (!auth) throw unauthorized();
  return auth;
}

export function requirePermission(c: Context<AppEnv>, permission: string): AuthContext {
  const auth = requireAuth(c);
  if (!auth.permissions.has(permission)) {
    throw forbidden(`Permission requise : ${permission}.`);
  }
  return auth;
}

export interface Scope {
  clause: string;
  params: unknown[];
}

const NONE: Scope = { clause: "0 = 1", params: [] };
const ALL: Scope = { clause: "1 = 1", params: [] };

export function clientScope(auth: AuthContext, alias = "c"): Scope {
  switch (auth.user.data_scope) {
    case "all":
      return ALL;
    case "agency":
      return { clause: `${alias}.agency_id = ?`, params: [auth.user.agency_id] };
    case "self":
      return { clause: `${alias}.user_id = ?`, params: [auth.user.id] };
    case "own":
      return {
        clause: `${alias}.id IN (SELECT b.client_id FROM bookings b JOIN assignments a ON a.booking_id = b.id WHERE a.worker_user_id = ?)`,
        params: [auth.user.id],
      };
    default:
      return NONE;
  }
}

export function bookingScope(auth: AuthContext, alias = "b"): Scope {
  switch (auth.user.data_scope) {
    case "all":
      return ALL;
    case "agency":
      return { clause: `${alias}.agency_id = ?`, params: [auth.user.agency_id] };
    case "self":
      return {
        clause: `${alias}.client_id IN (SELECT id FROM clients WHERE user_id = ?)`,
        params: [auth.user.id],
      };
    case "own":
      return {
        clause: `${alias}.id IN (SELECT booking_id FROM assignments WHERE worker_user_id = ?)`,
        params: [auth.user.id],
      };
    default:
      return NONE;
  }
}

export function requestScope(auth: AuthContext, alias = "r"): Scope {
  switch (auth.user.data_scope) {
    case "all":
      return ALL;
    case "agency":
      return { clause: `${alias}.agency_id = ?`, params: [auth.user.agency_id] };
    case "self":
      return {
        clause: `${alias}.client_id IN (SELECT id FROM clients WHERE user_id = ?)`,
        params: [auth.user.id],
      };
    default:
      return NONE;
  }
}

export function interventionScope(auth: AuthContext, alias = "i"): Scope {
  switch (auth.user.data_scope) {
    case "all":
      return ALL;
    case "agency":
      return {
        clause: `${alias}.worker_user_id IN (SELECT id FROM users WHERE agency_id = ?)`,
        params: [auth.user.agency_id],
      };
    case "self":
      return {
        clause: `${alias}.booking_id IN (SELECT b.id FROM bookings b JOIN clients c ON c.id = b.client_id WHERE c.user_id = ?)`,
        params: [auth.user.id],
      };
    case "own":
      return { clause: `${alias}.worker_user_id = ?`, params: [auth.user.id] };
    default:
      return NONE;
  }
}

export function invoiceScope(auth: AuthContext, alias = "inv"): Scope {
  switch (auth.user.data_scope) {
    case "all":
      return ALL;
    case "agency":
      return {
        clause: `${alias}.client_id IN (SELECT id FROM clients WHERE agency_id = ?)`,
        params: [auth.user.agency_id],
      };
    case "self":
      return {
        clause: `${alias}.client_id IN (SELECT id FROM clients WHERE user_id = ?)`,
        params: [auth.user.id],
      };
    default:
      return NONE;
  }
}

export async function clientIdForUser(env: Env, userId: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT id FROM clients WHERE user_id = ?")
    .bind(userId)
    .first<{ id: string }>();
  return row?.id ?? null;
}

/** Vérifie qu'un client appartient au périmètre de l'utilisateur. */
export async function assertClientAccess(
  env: Env,
  auth: AuthContext,
  clientId: string,
): Promise<{ id: string; agency_id: string | null; user_id: string | null }> {
  const row = await env.DB.prepare(
    "SELECT id, agency_id, user_id FROM clients WHERE id = ? AND " + clientScope(auth).clause,
  )
    .bind(clientId, ...clientScope(auth).params)
    .first<{ id: string; agency_id: string | null; user_id: string | null }>();
  if (!row) throw forbidden("Ce dossier client n'est pas dans votre périmètre.");
  return row;
}
