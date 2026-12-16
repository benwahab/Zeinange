import type { AppEnv } from "../env";
import type { Context } from "hono";
import { newId } from "./ids";
import { nowIso } from "./http";

export interface AuditInput {
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
}

/** Journalise une action sensible. N'échoue jamais la requête appelante. */
export async function audit(c: Context<AppEnv>, input: AuditInput): Promise<void> {
  try {
    const auth = c.get("auth");
    await c.env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_email, actor_role, action, entity_type, entity_id, ip, user_agent, metadata, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        newId("aud"),
        auth?.user.id ?? null,
        auth?.user.email ?? null,
        auth?.user.role_code ?? null,
        input.action,
        input.entityType ?? null,
        input.entityId ?? null,
        c.get("clientIp") ?? null,
        (c.req.header("user-agent") ?? "").slice(0, 300) || null,
        input.metadata ? JSON.stringify(input.metadata) : null,
        nowIso(),
      )
      .run();
  } catch (error) {
    console.error("audit_failed", input.action, error);
  }
}
