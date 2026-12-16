import { createApp } from "./app";
import type { Env } from "./env";
import { purgeExpiredRateLimits } from "./lib/rate";

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        await purgeExpiredRateLimits(env);
        const now = new Date().toISOString();
        await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ? OR revoked_at IS NOT NULL")
          .bind(now)
          .run();
        await env.DB.prepare("DELETE FROM login_attempts WHERE created_at < ?")
          .bind(new Date(Date.now() - 30 * 86_400_000).toISOString())
          .run();
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
