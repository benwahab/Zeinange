import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, AuthContext } from "../env";
import { requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { conflict, notFound, nowIso, pagination } from "../lib/http";
import { newId, newReference } from "../lib/ids";
import { notifyClientUser } from "../lib/notify";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

function quoteScope(auth: AuthContext, alias = "q") {
  switch (auth.user.data_scope) {
    case "all":
      return { clause: "1 = 1", params: [] as unknown[] };
    case "agency":
      return {
        clause: `${alias}.client_id IN (SELECT id FROM clients WHERE agency_id = ?)`,
        params: [auth.user.agency_id] as unknown[],
      };
    case "self":
      return {
        clause: `${alias}.client_id IN (SELECT id FROM clients WHERE user_id = ?)`,
        params: [auth.user.id] as unknown[],
      };
    default:
      return { clause: "0 = 1", params: [] as unknown[] };
  }
}

router.get("/quotes", async (c) => {
  const auth = requirePermission(c, "quotes.read");
  const scope = quoteScope(auth);
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const status = c.req.query("status") ?? null;

  const rows = await c.env.DB.prepare(
    `SELECT q.id, q.reference, q.status, q.total, q.currency, q.valid_until, q.created_at,
            c.full_name AS client_name, r.reference AS request_reference
       FROM quotes q
       LEFT JOIN clients c ON c.id = q.client_id
       LEFT JOIN service_requests r ON r.id = q.service_request_id
      WHERE ${scope.clause} AND (? IS NULL OR q.status = ?)
      ORDER BY q.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, status, status, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM quotes q WHERE ${scope.clause}`)
    .bind(...scope.params)
    .first<{ n: number }>();

  return c.json({ items: rows.results ?? [], page, pageSize, total: total?.n ?? 0 });
});

const itemSchema = z.object({
  label: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500).optional(),
  quantity: z.coerce.number().int().min(1).max(1000),
  unit_price: z.coerce.number().int().min(0).max(100_000_000),
});

const createSchema = z.object({
  client_id: z.string().trim().min(1),
  service_request_id: z.string().trim().optional(),
  valid_until: z.string().trim().optional(),
  notes: z.string().trim().max(1000).optional(),
  items: z.array(itemSchema).min(1).max(50),
});

router.post("/quotes", async (c) => {
  const auth = requirePermission(c, "quotes.write");
  const input = await parseBody(c, createSchema);

  const client = await c.env.DB.prepare("SELECT id FROM clients WHERE id = ?")
    .bind(input.client_id)
    .first<{ id: string }>();
  if (!client) throw notFound("Client introuvable.");

  const subtotal = input.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const quoteId = newId("qte");
  const reference = newReference("quote");

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO quotes (id, reference, service_request_id, client_id, currency, subtotal, total, status,
         valid_until, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'XOF', ?, ?, 'draft', ?, ?, ?, ?, ?)`,
    ).bind(
      quoteId,
      reference,
      input.service_request_id ?? null,
      client.id,
      subtotal,
      subtotal,
      input.valid_until ?? null,
      input.notes ?? null,
      auth.user.id,
      nowIso(),
      nowIso(),
    ),
    ...input.items.map((item, index) =>
      c.env.DB.prepare(
        `INSERT INTO quote_items (id, quote_id, label, description, quantity, unit_price, total, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        newId("qit"),
        quoteId,
        item.label,
        item.description ?? null,
        item.quantity,
        item.unit_price,
        item.quantity * item.unit_price,
        index,
      ),
    ),
  ];

  if (input.service_request_id) {
    statements.push(
      c.env.DB.prepare(
        `UPDATE service_requests SET status = 'quoted', updated_at = ?
          WHERE id = ? AND status IN ('submitted','under_review')`,
      ).bind(nowIso(), input.service_request_id),
    );
  }

  await c.env.DB.batch(statements);
  await audit(c, {
    action: "quote.created",
    entityType: "quote",
    entityId: quoteId,
    metadata: { reference, total: subtotal },
  });
  return c.json({ id: quoteId, reference, total: subtotal }, 201);
});

router.get("/quotes/:id", async (c) => {
  const auth = requirePermission(c, "quotes.read");
  const scope = quoteScope(auth);
  const quote = await c.env.DB.prepare(
    `SELECT q.*, c.full_name AS client_name FROM quotes q LEFT JOIN clients c ON c.id = q.client_id
      WHERE q.id = ? AND ${scope.clause}`,
  )
    .bind(c.req.param("id"), ...scope.params)
    .first<Record<string, unknown>>();
  if (!quote) throw notFound("Devis introuvable.");

  const items = await c.env.DB.prepare(
    "SELECT id, label, description, quantity, unit_price, total FROM quote_items WHERE quote_id = ? ORDER BY position",
  )
    .bind(quote.id as string)
    .all<Record<string, unknown>>();

  return c.json({ quote, items: items.results ?? [] });
});

const updateSchema = z.object({
  notes: z.string().trim().max(1000).optional(),
  valid_until: z.string().trim().optional(),
  status: z.enum(["draft", "sent", "accepted", "rejected", "expired"]).optional(),
  items: z.array(itemSchema).min(1).max(50).optional(),
});

router.patch("/quotes/:id", async (c) => {
  const auth = requirePermission(c, "quotes.write");
  const id = c.req.param("id");
  const input = await parseBody(c, updateSchema);

  const quote = await c.env.DB.prepare(
    "SELECT id, status, client_id, service_request_id FROM quotes WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; status: string; client_id: string; service_request_id: string | null }>();
  if (!quote) throw notFound("Devis introuvable.");
  if (quote.status !== "draft" && input.items) {
    throw conflict("Un devis déjà transmis ne peut plus être modifié.");
  }

  const statements: D1PreparedStatement[] = [];
  let subtotal: number | null = null;

  if (input.items) {
    subtotal = input.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
    statements.push(c.env.DB.prepare("DELETE FROM quote_items WHERE quote_id = ?").bind(id));
    for (const [index, item] of input.items.entries()) {
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO quote_items (id, quote_id, label, description, quantity, unit_price, total, position)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          newId("qit"),
          id,
          item.label,
          item.description ?? null,
          item.quantity,
          item.unit_price,
          item.quantity * item.unit_price,
          index,
        ),
      );
    }
  }

  statements.push(
    c.env.DB.prepare(
      `UPDATE quotes SET notes = COALESCE(?, notes), valid_until = COALESCE(?, valid_until),
         subtotal = COALESCE(?, subtotal), total = COALESCE(?, total), status = COALESCE(?, status),
         sent_at = CASE WHEN ? = 'sent' THEN ? ELSE sent_at END,
         decided_at = CASE WHEN ? IN ('accepted','rejected') THEN ? ELSE decided_at END,
         updated_at = ?
       WHERE id = ?`,
    ).bind(
      input.notes ?? null,
      input.valid_until ?? null,
      subtotal,
      subtotal,
      input.status ?? null,
      input.status ?? null,
      nowIso(),
      input.status ?? null,
      nowIso(),
      nowIso(),
      id,
    ),
  );

  await c.env.DB.batch(statements);

  if (input.status === "sent") {
    await notifyClientUser(c.env, quote.client_id, {
      type: "quote.sent",
      title: "Un devis vous a été transmis",
      body: "Consultez votre espace pour prendre connaissance du devis.",
      data: { quote_id: id },
    });
  }
  if (input.status === "accepted" && quote.service_request_id) {
    await c.env.DB.prepare(
      `UPDATE service_requests SET status = 'accepted', updated_at = ?
        WHERE id = ? AND status IN ('quoted','under_review','submitted')`,
    )
      .bind(nowIso(), quote.service_request_id)
      .run();
  }

  await audit(c, {
    action: "quote.updated",
    entityType: "quote",
    entityId: id,
    metadata: { status: input.status ?? null, items_replaced: !!input.items },
  });
  return c.json({ ok: true });
});

export default router;
