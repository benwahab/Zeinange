import type { Env } from "../env";
import { nowIso } from "./http";
import { newId } from "./ids";
import { getSetting } from "./settings";

export interface MailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
  template: string;
  metadata?: Record<string, unknown> | null;
}

export type MailStatus = "sent" | "queued" | "failed";

interface SendEmailBinding {
  send(message: {
    to: string | string[];
    from: { address: string; name?: string };
    subject: string;
    text: string;
    html?: string;
  }): Promise<unknown>;
}

/**
 * Envoi transactionnel via le binding Cloudflare `send_email` (Email Routing).
 * Sans binding ou sans adresse d'expédition configurée, le message est conservé
 * dans `email_outbox` avec le statut `queued` : rien n'est perdu, mais rien n'est
 * annoncé comme envoyé. Aucun fournisseur externe n'est utilisé.
 */
export async function sendMail(env: Env, input: MailInput): Promise<MailStatus> {
  const id = newId("eml");
  const binding = (env as Env & { EMAIL?: SendEmailBinding }).EMAIL;
  const sender = (await getSetting(env, "email_sender_address", "")).trim();
  const senderName = (await getSetting(env, "email_sender_name", "ZEINANGE")).trim() || "ZEINANGE";

  let status: MailStatus = "queued";
  let error: string | null = null;

  if (binding && sender) {
    try {
      await binding.send({
        to: input.to,
        from: { address: sender, name: senderName },
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
      });
      status = "sent";
    } catch (cause) {
      status = "failed";
      error = cause instanceof Error ? cause.message : String(cause);
    }
  } else if (!sender) {
    error = "Adresse d'expédition non configurée (paramètre email_sender_address).";
  } else {
    error = "Binding EMAIL absent de ce déploiement.";
  }

  await env.DB.prepare(
    `INSERT INTO email_outbox
       (id, to_email, subject, body_text, body_html, template, status, provider, error, metadata, created_at, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'cloudflare-email', ?, ?, ?, ?)`,
  )
    .bind(
      id,
      input.to,
      input.subject,
      input.text,
      input.html ?? null,
      input.template,
      status,
      error,
      input.metadata ? JSON.stringify(input.metadata) : null,
      nowIso(),
      status === "sent" ? nowIso() : null,
    )
    .run();

  return status;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

function safeEmailHref(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export function renderLayout(title: string, paragraphs: string[], action?: { label: string; url: string }) {
  const body = paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#1f2a37">${escapeHtml(paragraph)}</p>`,
    )
    .join("");
  const safeUrl = action ? safeEmailHref(action.url) : null;
  const button = action
    ? safeUrl
      ? `<p style="margin:24px 0"><a href="${escapeHtml(safeUrl)}" style="display:inline-block;background:#0f766e;color:#ffffff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600;font-size:15px">${escapeHtml(action.label)}</a></p>
       <p style="margin:0 0 8px;font-size:13px;color:#4b5563">Si le bouton ne fonctionne pas, copiez ce lien :<br><span style="word-break:break-all">${escapeHtml(safeUrl)}</span></p>`
      : `<p style="margin:24px 0;font-size:14px;color:#4b5563">${escapeHtml(action.label)} : lien indisponible.</p>`
    : "";
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f1fbf8;padding:24px;font-family:Segoe UI,Helvetica,Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px">
    <p style="margin:0 0 20px;font-size:18px;font-weight:700;color:#0f766e;letter-spacing:1px">ZEINANGE</p>
    <h1 style="margin:0 0 18px;font-size:20px;color:#111827">${escapeHtml(title)}</h1>
    ${body}${button}
    <p style="margin:24px 0 0;font-size:12px;color:#6b7280">Accompagnement à domicile — Zinder, Niger. Message automatique, ne pas répondre.</p>
  </div>
</body></html>`;
}

export function plainText(paragraphs: string[], action?: { label: string; url: string }) {
  const lines = [...paragraphs];
  if (action) lines.push("", `${action.label} : ${action.url}`);
  lines.push("", "ZEINANGE — Accompagnement à domicile, Zinder, Niger.");
  return lines.join("\n");
}
