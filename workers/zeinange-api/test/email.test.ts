import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { bootstrapSuperAdmin, call, login } from "./helpers";

const DB = (env as unknown as { DB: D1Database }).DB;

async function lastEmail(template: string, to: string) {
  return DB.prepare(
    `SELECT id, to_email, subject, body_text, status, error FROM email_outbox
      WHERE template = ? AND to_email = ? ORDER BY created_at DESC LIMIT 1`,
  )
    .bind(template, to)
    .first<{
      id: string;
      to_email: string;
      subject: string;
      body_text: string;
      status: string;
      error: string | null;
    }>();
}

function tokenFromBody(body: string): string {
  const match = body.match(/token=([A-Za-z0-9_-]+)/);
  if (!match?.[1]) throw new Error("jeton absent du message");
  return match[1];
}

describe("e-mails transactionnels", () => {
  it("met en file l'e-mail de vérification à l'inscription et confirme l'adresse", async () => {
    const registration = await call("/api/auth/register", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.20.0.1" },
      body: {
        full_name: "Cliente Fati",
        email: "fati@zeinange.test",
        phone: "+22790001010",
        password: "MotDePasse2026!",
        consent: true,
      },
    });
    expect(registration.status).toBe(201);

    const mail = await lastEmail("verify_email", "fati@zeinange.test");
    expect(mail).toBeTruthy();
    // Aucun domaine rattaché à Cloudflare Email : le message est conservé, pas envoyé.
    expect(mail!.status).toBe("queued");
    expect(mail!.error).toBeTruthy();

    const session = {
      cookie: (registration.res.headers as unknown as { getSetCookie: () => string[] })
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; "),
      csrf: registration.data.csrfToken,
    };
    const meBefore = await call("/api/auth/me", { session });
    expect(meBefore.data.email_verified_at).toBeNull();

    const token = tokenFromBody(mail!.body_text);
    const confirm = await call("/api/auth/email/verify/confirm", {
      method: "POST",
      body: { token },
    });
    expect(confirm.status).toBe(200);

    const meAfter = await call("/api/auth/me", { session });
    expect(meAfter.data.email_verified_at).toBeTruthy();

    const reuse = await call("/api/auth/email/verify/confirm", {
      method: "POST",
      body: { token },
    });
    expect(reuse.status).toBe(400);
  });

  it("réinitialise le mot de passe via un jeton envoyé par e-mail", async () => {
    await bootstrapSuperAdmin();

    const forgot = await call("/api/auth/password/forgot", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.20.0.2" },
      body: { email: "direction@zeinange.test" },
    });
    expect(forgot.status).toBe(200);

    const mail = await lastEmail("reset_password", "direction@zeinange.test");
    expect(mail).toBeTruthy();
    expect(mail!.status).toBe("queued");

    const token = tokenFromBody(mail!.body_text);
    const weak = await call("/api/auth/password/reset", {
      method: "POST",
      body: { token, new_password: "court" },
    });
    expect(weak.status).toBe(409);

    const reset = await call("/api/auth/password/reset", {
      method: "POST",
      body: { token, new_password: "NouveauMotDePasse2026!" },
    });
    expect(reset.status).toBe(200);

    const oldPassword = await call("/api/auth/login", {
      method: "POST",
      body: { email: "direction@zeinange.test", password: "MotDePasse2026!" },
    });
    expect(oldPassword.status).toBe(401);

    const newPassword = await login("direction@zeinange.test", "NouveauMotDePasse2026!");
    expect(newPassword.csrf).toBeTruthy();
  });

  it("ne révèle pas l'existence d'un compte sur la demande de réinitialisation", async () => {
    const response = await call("/api/auth/password/forgot", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.20.0.3" },
      body: { email: "inconnu@zeinange.test" },
    });
    expect(response.status).toBe(200);
    expect(response.data.ok).toBe(true);
    expect(await lastEmail("reset_password", "inconnu@zeinange.test")).toBeFalsy();
  });

  it("refuse un jeton de réinitialisation invalide", async () => {
    const response = await call("/api/auth/password/reset", {
      method: "POST",
      body: { token: "jeton-totalement-invalide-123456", new_password: "MotDePasse2026!" },
    });
    expect(response.status).toBe(400);
  });

  it("expose la file d'envoi à l'administration et permet un renvoi", async () => {
    const admin = await login("direction@zeinange.test", "NouveauMotDePasse2026!");

    const list = await call("/api/admin/email-outbox", { session: admin });
    expect(list.status).toBe(200);
    expect(list.data.total).toBeGreaterThan(0);
    expect(list.data.items[0].to_email).toBeTruthy();

    const queued = list.data.items.find((item: any) => item.status === "queued");
    expect(queued).toBeTruthy();

    const retry = await call(`/api/admin/email-outbox/${queued.id}/retry`, {
      method: "POST",
      session: admin,
    });
    expect(retry.status).toBe(200);
    // Sans binding EMAIL, le renvoi reste en file : l'API ne prétend pas avoir envoyé.
    expect(retry.data.status).toBe("queued");
  });

  it("refuse la consultation de la file à un utilisateur non autorisé", async () => {
    const response = await call("/api/admin/email-outbox");
    expect(response.status).toBe(401);
  });
});
