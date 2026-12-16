import { Hono } from "hono";
import type { AppEnv } from "../env";
import { requireAuth } from "../lib/access";
import { nowIso, pagination } from "../lib/http";

const router = new Hono<AppEnv>();

router.get("/notifications", async (c) => {
  const auth = requireAuth(c);
  const { page, pageSize, offset } = pagination(new URL(c.req.url), 30);
  const status = c.req.query("status") ?? null;

  const rows = await c.env.DB.prepare(
    `SELECT id, type, title, body, data, channel, status, created_at, read_at
       FROM notifications
      WHERE user_id = ? AND (? IS NULL OR status = ?)
      ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(auth.user.id, status, status, pageSize, offset)
    .all<Record<string, unknown>>();

  const unread = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND status = 'unread'",
  )
    .bind(auth.user.id)
    .first<{ n: number }>();

  return c.json({
    items: (rows.results ?? []).map((row) => ({
      ...row,
      data: row.data ? JSON.parse(String(row.data)) : null,
    })),
    page,
    pageSize,
    unread: unread?.n ?? 0,
  });
});

router.get("/notifications/unread-count", async (c) => {
  const auth = requireAuth(c);
  const row = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND status = 'unread'",
  )
    .bind(auth.user.id)
    .first<{ n: number }>();
  return c.json({ unread: row?.n ?? 0 });
});

router.post("/notifications/:id/read", async (c) => {
  const auth = requireAuth(c);
  await c.env.DB.prepare(
    "UPDATE notifications SET status = 'read', read_at = ? WHERE id = ? AND user_id = ? AND status = 'unread'",
  )
    .bind(nowIso(), c.req.param("id"), auth.user.id)
    .run();
  return c.json({ ok: true });
});

router.post("/notifications/read-all", async (c) => {
  const auth = requireAuth(c);
  await c.env.DB.prepare(
    "UPDATE notifications SET status = 'read', read_at = ? WHERE user_id = ? AND status = 'unread'",
  )
    .bind(nowIso(), auth.user.id)
    .run();
  return c.json({ ok: true });
});

export default router;
