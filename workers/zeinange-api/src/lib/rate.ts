import type { Env } from "../env";
import { tooManyRequests } from "./http";

/**
 * Limitation de débit persistante (D1) : fenêtre fixe par clé.
 * Volontairement simple, suffisant pour freiner le brute-force et le spam.
 */
export async function enforceRateLimit(
  env: Env,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / windowSeconds) * windowSeconds;
  const expiresAt = windowStart + windowSeconds * 2;

  await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count, expires_at)
     VALUES (?, ?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start = excluded.window_start THEN rate_limits.count + 1 ELSE 1 END,
       window_start = excluded.window_start,
       expires_at = excluded.expires_at`,
  )
    .bind(key, windowStart, expiresAt)
    .run();

  const row = await env.DB.prepare("SELECT count, window_start FROM rate_limits WHERE key = ?")
    .bind(key)
    .first<{ count: number; window_start: number }>();

  if (row && row.window_start === windowStart && row.count > limit) {
    throw tooManyRequests();
  }
}

export async function purgeExpiredRateLimits(env: Env): Promise<void> {
  await env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?")
    .bind(Math.floor(Date.now() / 1000))
    .run();
}
