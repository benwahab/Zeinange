import type { Env } from "../env";
import { randomToken, sha256Hex } from "./crypto";
import { newId } from "./ids";
import { nowIso } from "./http";

export type EmailTokenPurpose = "verify_email" | "reset_password";

const TTL_MINUTES: Record<EmailTokenPurpose, number> = {
  verify_email: 48 * 60,
  reset_password: 60,
};

/**
 * Émet un jeton à usage unique. Seul le condensat SHA-256 est stocké : la valeur
 * en clair n'existe que dans l'e-mail envoyé. Les jetons précédents non utilisés
 * du même type sont invalidés.
 */
export async function issueEmailToken(
  env: Env,
  userId: string,
  purpose: EmailTokenPurpose,
  requestedIp: string | null,
): Promise<{ token: string; expiresAt: string }> {
  const timestamp = nowIso();
  await env.DB.prepare(
    "UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL",
  )
    .bind(timestamp, userId, purpose)
    .run();

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + TTL_MINUTES[purpose] * 60_000).toISOString();

  await env.DB.prepare(
    `INSERT INTO email_tokens (id, user_id, purpose, token_hash, expires_at, requested_ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(newId("tok"), userId, purpose, await sha256Hex(token), expiresAt, requestedIp, timestamp)
    .run();

  return { token, expiresAt };
}

export async function consumeEmailToken(
  env: Env,
  token: string,
  purpose: EmailTokenPurpose,
): Promise<{ userId: string } | null> {
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT id, user_id FROM email_tokens
      WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?`,
  )
    .bind(hash, purpose, nowIso())
    .first<{ id: string; user_id: string }>();
  if (!row) return null;

  const updated = await env.DB.prepare(
    "UPDATE email_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL",
  )
    .bind(nowIso(), row.id)
    .run();
  if ((updated.meta?.changes ?? 0) === 0) return null;

  return { userId: row.user_id };
}

export async function purgeExpiredEmailTokens(env: Env): Promise<void> {
  await env.DB.prepare("DELETE FROM email_tokens WHERE expires_at < ?")
    .bind(new Date(Date.now() - 86_400_000).toISOString())
    .run();
}
