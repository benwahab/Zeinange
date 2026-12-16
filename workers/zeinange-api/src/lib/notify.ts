import type { Env } from "../env";
import { newId } from "./ids";
import { nowIso } from "./http";

export interface NotificationInput {
  type: string;
  title: string;
  body?: string | null;
  data?: Record<string, unknown> | null;
}

export async function notifyUser(
  env: Env,
  userId: string,
  input: NotificationInput,
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO notifications (id, user_id, type, title, body, data, channel, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'in_app', 'unread', ?)`,
  )
    .bind(
      newId("ntf"),
      userId,
      input.type,
      input.title,
      input.body ?? null,
      input.data ? JSON.stringify(input.data) : null,
      nowIso(),
    )
    .run();
}

/**
 * Notifie tous les utilisateurs actifs disposant d'une permission donnée.
 * `agencyId` restreint aux utilisateurs de l'agence lorsqu'il est fourni.
 */
export async function notifyPermission(
  env: Env,
  permission: string,
  input: NotificationInput,
  agencyId?: string | null,
): Promise<void> {
  const rows = await env.DB.prepare(
    `SELECT DISTINCT u.id
       FROM users u
       JOIN role_permissions rp ON rp.role_id = u.role_id
      WHERE rp.permission_code = ? AND u.status = 'active'
        AND (? IS NULL OR u.agency_id = ?)`,
  )
    .bind(permission, agencyId ?? null, agencyId ?? null)
    .all<{ id: string }>();

  for (const row of rows.results ?? []) {
    await notifyUser(env, row.id, input);
  }
}

export async function notifyClientUser(
  env: Env,
  clientId: string,
  input: NotificationInput,
): Promise<void> {
  const row = await env.DB.prepare("SELECT user_id FROM clients WHERE id = ?")
    .bind(clientId)
    .first<{ user_id: string | null }>();
  if (row?.user_id) await notifyUser(env, row.user_id, input);
}
