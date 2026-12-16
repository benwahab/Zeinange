import type { Env } from "../env";
import { nowIso } from "./http";
import { newId } from "./ids";

export interface ClientAlert {
  key: string;
  type: "booking_reminder" | "monthly_reminder" | "invoice_due_soon" | "invoice_overdue";
  title: string;
  body: string;
  due_at: string | null;
  data: Record<string, unknown>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const REMINDER_WINDOW_DAYS = 2;
const DUE_SOON_WINDOW_DAYS = 7;
const HISTORY_WINDOW_DAYS = 400;

/** Une périodicité mensuelle est reconnue sur le libellé libre saisi par l'administration. */
export function isMonthlyRecurrence(recurrence: string | null | undefined): boolean {
  if (!recurrence) return false;
  return /mois|month/i.test(recurrence);
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

async function persist(env: Env, userId: string, alert: ClientAlert): Promise<void> {
  await env.DB.prepare(
    `INSERT OR IGNORE INTO notifications (id, user_id, type, title, body, data, channel, status, dedupe_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'in_app', 'unread', ?, ?)`,
  )
    .bind(
      newId("ntf"),
      userId,
      alert.type,
      alert.title,
      alert.body,
      JSON.stringify({ ...alert.data, key: alert.key }),
      alert.key,
      nowIso(),
    )
    .run();
}

/**
 * Calcule les alertes utiles du client (prestation à venir, échéance de facture, rappel mensuel)
 * et les enregistre une seule fois grâce à `notifications.dedupe_key`.
 *
 * Aucune alerte n'est inventée : sans réservation confirmée ni facture émise, la liste reste vide.
 */
export async function generateClientAlerts(
  env: Env,
  userId: string,
  clientId: string,
  now: Date = new Date(),
): Promise<ClientAlert[]> {
  const nowIsoValue = now.toISOString();
  const reminderHorizon = new Date(now.getTime() + REMINDER_WINDOW_DAYS * DAY_MS).toISOString();
  const dueHorizon = new Date(now.getTime() + DUE_SOON_WINDOW_DAYS * DAY_MS).toISOString();
  const historyStart = new Date(now.getTime() - HISTORY_WINDOW_DAYS * DAY_MS).toISOString();

  const bookings = await env.DB.prepare(
    `SELECT b.id, b.reference, b.status, b.scheduled_start_at, b.recurrence, s.name AS service_name
       FROM bookings b JOIN services s ON s.id = b.service_id
      WHERE b.client_id = ? AND b.status IN ('confirmed','assigned','in_progress','completed')
        AND b.scheduled_start_at >= ?
      ORDER BY b.scheduled_start_at
      LIMIT 50`,
  )
    .bind(clientId, historyStart)
    .all<Record<string, string | null>>();

  const invoices = await env.DB.prepare(
    `SELECT inv.id, inv.reference, inv.total, inv.amount_paid, inv.currency, inv.due_at
       FROM invoices inv
      WHERE inv.client_id = ? AND inv.status IN ('issued','partially_paid')
        AND inv.due_at IS NOT NULL AND inv.due_at <= ?
      ORDER BY inv.due_at
      LIMIT 50`,
  )
    .bind(clientId, dueHorizon)
    .all<Record<string, string | number | null>>();

  const alerts: ClientAlert[] = [];

  for (const booking of bookings.results ?? []) {
    const start = String(booking.scheduled_start_at ?? "");
    const startDate = new Date(start);
    if (!start || Number.isNaN(startDate.getTime())) continue;

    const upcoming = start >= nowIsoValue && start <= reminderHorizon;
    if (upcoming && ["confirmed", "assigned", "in_progress"].includes(String(booking.status))) {
      alerts.push({
        key: `booking-reminder:${booking.id}:${dayKey(startDate)}`,
        type: "booking_reminder",
        title: "Prestation à venir",
        body: `${booking.service_name ?? "Prestation"} — ${booking.reference ?? ""} le ${start.slice(0, 10)}.`,
        due_at: start,
        data: { booking_id: booking.id, reference: booking.reference },
      });
    }

    if (isMonthlyRecurrence(booking.recurrence) && startDate <= now) {
      alerts.push({
        key: `monthly-reminder:${booking.id}:${monthKey(now)}`,
        type: "monthly_reminder",
        title: "Prestation mensuelle",
        body: `${booking.service_name ?? "Prestation"} — ${booking.reference ?? ""} : suivi du mois en cours.`,
        due_at: null,
        data: { booking_id: booking.id, reference: booking.reference, recurrence: booking.recurrence },
      });
    }
  }

  for (const invoice of invoices.results ?? []) {
    const due = String(invoice.due_at ?? "");
    const dueDate = new Date(due);
    if (!due || Number.isNaN(dueDate.getTime())) continue;

    const remaining = Number(invoice.total ?? 0) - Number(invoice.amount_paid ?? 0);
    if (remaining <= 0) continue;

    const overdue = due < nowIsoValue;
    alerts.push({
      key: `${overdue ? "invoice-overdue" : "invoice-due-soon"}:${invoice.id}`,
      type: overdue ? "invoice_overdue" : "invoice_due_soon",
      title: overdue ? "Facture échue" : "Échéance de facture",
      body: `${invoice.reference ?? "Facture"} — ${remaining} ${invoice.currency ?? "XOF"} à régler avant le ${due.slice(0, 10)}.`,
      due_at: due,
      data: { invoice_id: invoice.id, reference: invoice.reference, remaining },
    });
  }

  for (const alert of alerts) {
    await persist(env, userId, alert);
  }
  return alerts;
}
