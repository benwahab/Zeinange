import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { invoiceScope, requirePermission } from "../lib/access";
import { audit } from "../lib/audit";
import { conflict, notFound, nowIso, pagination } from "../lib/http";
import { newId, newReference } from "../lib/ids";
import { notifyClientUser } from "../lib/notify";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

router.get("/invoices", async (c) => {
  const auth = requirePermission(c, "finance.read");
  const scope = invoiceScope(auth, "inv");
  const { page, pageSize, offset } = pagination(new URL(c.req.url));
  const status = c.req.query("status") ?? null;

  const rows = await c.env.DB.prepare(
    `SELECT inv.id, inv.reference, inv.status, inv.total, inv.amount_paid, inv.currency, inv.issued_at,
            inv.due_at, inv.created_at, cl.full_name AS client_name, b.reference AS booking_reference,
            b.recurrence AS recurrence
       FROM invoices inv
       JOIN clients cl ON cl.id = inv.client_id
       LEFT JOIN bookings b ON b.id = inv.booking_id
      WHERE ${scope.clause} AND (? IS NULL OR inv.status = ?)
      ORDER BY inv.created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...scope.params, status, status, pageSize, offset)
    .all<Record<string, unknown>>();

  const total = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM invoices inv WHERE ${scope.clause}`)
    .bind(...scope.params)
    .first<{ n: number }>();

  return c.json({ items: rows.results ?? [], page, pageSize, total: total?.n ?? 0 });
});

const itemSchema = z.object({
  label: z.string().trim().min(1).max(160),
  quantity: z.coerce.number().int().min(1).max(1000),
  unit_price: z.coerce.number().int().min(0).max(100_000_000),
});

const createSchema = z.object({
  client_id: z.string().trim().min(1),
  booking_id: z.string().trim().optional(),
  quote_id: z.string().trim().optional(),
  items: z.array(itemSchema).min(1).max(50),
  tax_amount: z.coerce.number().int().min(0).max(100_000_000).optional(),
  due_at: z.string().trim().optional(),
  notes: z.string().trim().max(1000).optional(),
});

router.post("/invoices", async (c) => {
  const auth = requirePermission(c, "finance.write");
  const input = await parseBody(c, createSchema);

  const client = await c.env.DB.prepare("SELECT id FROM clients WHERE id = ?")
    .bind(input.client_id)
    .first<{ id: string }>();
  if (!client) throw notFound("Client introuvable.");

  const subtotal = input.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const tax = input.tax_amount ?? 0;
  const total = subtotal + tax;

  const invoiceId = newId("ivc");
  const reference = newReference("invoice");

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO invoices (id, reference, client_id, booking_id, quote_id, currency, subtotal, tax_amount,
         total, amount_paid, status, due_at, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'XOF', ?, ?, ?, 0, 'draft', ?, ?, ?, ?, ?)`,
    ).bind(
      invoiceId,
      reference,
      client.id,
      input.booking_id ?? null,
      input.quote_id ?? null,
      subtotal,
      tax,
      total,
      input.due_at ?? null,
      input.notes ?? null,
      auth.user.id,
      nowIso(),
      nowIso(),
    ),
    ...input.items.map((item, index) =>
      c.env.DB.prepare(
        `INSERT INTO invoice_items (id, invoice_id, label, quantity, unit_price, total, position)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        newId("ivi"),
        invoiceId,
        item.label,
        item.quantity,
        item.unit_price,
        item.quantity * item.unit_price,
        index,
      ),
    ),
  ]);

  await audit(c, {
    action: "invoice.created",
    entityType: "invoice",
    entityId: invoiceId,
    metadata: { reference, total },
  });
  return c.json({ id: invoiceId, reference, total }, 201);
});

router.get("/invoices/:id", async (c) => {
  const auth = requirePermission(c, "finance.read");
  const scope = invoiceScope(auth, "inv");

  const invoice = await c.env.DB.prepare(
    `SELECT inv.*, cl.full_name AS client_name, cl.phone AS client_phone, b.reference AS booking_reference
       FROM invoices inv JOIN clients cl ON cl.id = inv.client_id
       LEFT JOIN bookings b ON b.id = inv.booking_id
      WHERE inv.id = ? AND ${scope.clause}`,
  )
    .bind(c.req.param("id"), ...scope.params)
    .first<Record<string, unknown>>();
  if (!invoice) throw notFound("Facture introuvable.");

  const items = await c.env.DB.prepare(
    "SELECT id, label, quantity, unit_price, total FROM invoice_items WHERE invoice_id = ? ORDER BY position",
  )
    .bind(invoice.id as string)
    .all<Record<string, unknown>>();

  const payments = await c.env.DB.prepare(
    `SELECT id, reference, amount, method, external_reference, received_at, notes
       FROM payments WHERE invoice_id = ? ORDER BY received_at`,
  )
    .bind(invoice.id as string)
    .all<Record<string, unknown>>();

  return c.json({ invoice, items: items.results ?? [], payments: payments.results ?? [] });
});

router.patch("/invoices/:id", async (c) => {
  const auth = requirePermission(c, "finance.write");
  const input = await parseBody(
    c,
    z.object({
      status: z.enum(["draft", "issued", "void"]).optional(),
      due_at: z.string().trim().optional(),
      notes: z.string().trim().max(1000).optional(),
    }),
  );

  const invoice = await c.env.DB.prepare("SELECT id, client_id, status FROM invoices WHERE id = ?")
    .bind(c.req.param("id"))
    .first<{ id: string; client_id: string; status: string }>();
  if (!invoice) throw notFound("Facture introuvable.");
  if (invoice.status === "paid" && input.status && input.status !== "void") {
    throw conflict("Une facture payée ne peut plus changer de statut.");
  }

  await c.env.DB.prepare(
    `UPDATE invoices SET status = COALESCE(?, status), due_at = COALESCE(?, due_at),
       notes = COALESCE(?, notes),
       issued_at = CASE WHEN ? = 'issued' THEN COALESCE(issued_at, ?) ELSE issued_at END,
       updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      input.status ?? null,
      input.due_at ?? null,
      input.notes ?? null,
      input.status ?? null,
      nowIso(),
      nowIso(),
      invoice.id,
    )
    .run();

  if (input.status === "issued") {
    await notifyClientUser(c.env, invoice.client_id, {
      type: "invoice.issued",
      title: "Une facture est disponible",
      body: "Consultez votre espace pour prendre connaissance de la facture.",
      data: { invoice_id: invoice.id },
    });
  }

  await audit(c, {
    action: "invoice.updated",
    entityType: "invoice",
    entityId: invoice.id,
    metadata: { status: input.status ?? null },
  });
  return c.json({ ok: true });
});

const paymentSchema = z.object({
  amount: z.coerce.number().int().min(1).max(100_000_000),
  method: z.enum(["cash", "mobile_money", "bank_transfer", "cheque", "other"]),
  external_reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

router.post("/invoices/:id/payments", async (c) => {
  const auth = requirePermission(c, "finance.write");
  const input = await parseBody(c, paymentSchema);

  const invoice = await c.env.DB.prepare(
    "SELECT id, reference, total, amount_paid, status FROM invoices WHERE id = ?",
  )
    .bind(c.req.param("id"))
    .first<{ id: string; reference: string; total: number; amount_paid: number; status: string }>();
  if (!invoice) throw notFound("Facture introuvable.");
  if (invoice.status === "draft") throw conflict("La facture doit être émise avant tout paiement.");
  if (invoice.status === "void") throw conflict("Cette facture est annulée.");

  const paymentId = newId("pay");
  const reference = newReference("payment");
  const amountPaid = invoice.amount_paid + input.amount;
  const status = amountPaid >= invoice.total ? "paid" : "partially_paid";

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO payments (id, reference, invoice_id, amount, method, external_reference, received_by,
         received_at, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      paymentId,
      reference,
      invoice.id,
      input.amount,
      input.method,
      input.external_reference ?? null,
      auth.user.id,
      nowIso(),
      input.notes ?? null,
      nowIso(),
    ),
    c.env.DB.prepare("UPDATE invoices SET amount_paid = ?, status = ?, updated_at = ? WHERE id = ?").bind(
      amountPaid,
      status,
      nowIso(),
      invoice.id,
    ),
  ]);

  await audit(c, {
    action: "payment.recorded",
    entityType: "invoice",
    entityId: invoice.id,
    metadata: { payment_id: paymentId, amount: input.amount, method: input.method },
  });
  return c.json({ id: paymentId, reference, amount_paid: amountPaid, status }, 201);
});

router.get("/finance/summary", async (c) => {
  const auth = requirePermission(c, "finance.read");
  const scope = invoiceScope(auth, "inv");

  const rows = await c.env.DB.prepare(
    `SELECT inv.status, COUNT(*) AS count, SUM(inv.total) AS total, SUM(inv.amount_paid) AS paid
       FROM invoices inv WHERE ${scope.clause} GROUP BY inv.status`,
  )
    .bind(...scope.params)
    .all<{ status: string; count: number; total: number | null; paid: number | null }>();

  const byStatus: Record<string, number> = { draft: 0, issued: 0, partially_paid: 0, paid: 0, void: 0 };
  let billed = 0;
  let collected = 0;

  for (const row of rows.results ?? []) {
    byStatus[row.status] = row.count;
    if (row.status !== "void") billed += row.total ?? 0;
    collected += row.paid ?? 0;
  }

  return c.json({ by_status: byStatus, billed, collected, outstanding: billed - collected });
});

export default router;
