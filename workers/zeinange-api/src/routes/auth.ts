import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv, Env } from "../env";
import { audit } from "../lib/audit";
import { checkPasswordStrength, hashPassword, verifyPassword } from "../lib/crypto";
import { newId, newReference } from "../lib/ids";
import { badRequest, conflict, forbidden, nowIso, unauthorized } from "../lib/http";
import { consumeEmailToken, issueEmailToken } from "../lib/emailTokens";
import { plainText, renderLayout, sendMail } from "../lib/mailer";
import { enforceRateLimit } from "../lib/rate";
import {
  applySessionCookies,
  isCrossOriginClient,
  requiresCsrf,
  clearSessionCookies,
  createSession,
  revokeSession,
  revokeUserSessions,
  verifyCsrf,
} from "../lib/session";
import { parseBody } from "../lib/validate";

const router = new Hono<AppEnv>();

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

router.post("/login", async (c) => {
  const ip = c.get("clientIp") ?? "unknown";
  await enforceRateLimit(c.env, `login-ip:${ip}`, 20, 900);

  const input = await parseBody(c, loginSchema);
  await enforceRateLimit(c.env, `login-account:${input.email}`, 10, 900);

  const user = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.password_hash, u.status, u.failed_login_count, u.locked_until,
            u.role_id, r.code AS role_code
       FROM users u JOIN roles r ON r.id = u.role_id
      WHERE u.email = ?`,
  )
    .bind(input.email)
    .first<{
      id: string;
      email: string;
      password_hash: string | null;
      status: string;
      failed_login_count: number;
      locked_until: string | null;
      role_id: string;
      role_code: string;
    }>();

  const registerFailure = async (userId: string | null) => {
    await c.env.DB.prepare(
      `INSERT INTO login_attempts (id, identifier, ip, success, created_at) VALUES (?, ?, ?, 0, ?)`,
    )
      .bind(newId("att"), input.email, ip, nowIso())
      .run();
    if (userId) {
      await c.env.DB.prepare(
        `UPDATE users
            SET failed_login_count = failed_login_count + 1,
                locked_until = CASE WHEN failed_login_count + 1 >= 8 THEN ? ELSE locked_until END
          WHERE id = ?`,
      )
        .bind(new Date(Date.now() + 15 * 60_000).toISOString(), userId)
        .run();
    }
  };

  if (!user) {
    await registerFailure(null);
    await audit(c, { action: "auth.login_failed", metadata: { email: input.email, reason: "unknown" } });
    throw unauthorized("Identifiants incorrects.");
  }

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    throw forbidden("Compte temporairement verrouillé. Réessayez dans quelques minutes.");
  }

  const valid = await verifyPassword(input.password, user.password_hash, c.env.AUTH_PEPPER ?? "");
  if (!valid) {
    await registerFailure(user.id);
    await audit(c, { action: "auth.login_failed", metadata: { email: input.email, reason: "bad_password" } });
    throw unauthorized("Identifiants incorrects.");
  }

  if (user.status !== "active") {
    await audit(c, {
      action: "auth.login_blocked",
      entityType: "user",
      entityId: user.id,
      metadata: { status: user.status },
    });
    throw forbidden("Ce compte n'est pas actif. Contactez ZEINANGE.");
  }

  await c.env.DB.prepare(
    `UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(nowIso(), nowIso(), user.id)
    .run();

  const session = await createSession(c.env, user.id, c.req.raw);
  applySessionCookies(c, session.token, session.csrfToken, session.expiresAt);

  await c.env.DB.prepare(
    `INSERT INTO login_attempts (id, identifier, ip, success, created_at) VALUES (?, ?, ?, 1, ?)`,
  )
    .bind(newId("att"), input.email, ip, nowIso())
    .run();

  await audit(c, { action: "auth.login", entityType: "user", entityId: user.id });

  // Le jeton n'est renvoyé qu'aux clients natifs (origine croisée autorisée) pour un stockage sécurisé.
  return c.json({
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
    ...(isCrossOriginClient(c) ? { token: session.token } : {}),
  });
});

router.post("/logout", async (c) => {
  const auth = c.get("auth");
  if (auth) {
    if (requiresCsrf(c) && !(await verifyCsrf(c))) throw forbidden("Jeton CSRF invalide.");
    await revokeSession(c.env, auth.session_id);
    await audit(c, { action: "auth.logout", entityType: "user", entityId: auth.user.id });
  }
  clearSessionCookies(c);
  return c.json({ ok: true });
});

const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().min(6).max(30),
  password: z.string().min(1).max(200),
  address_line: z.string().trim().max(300).optional(),
  locality_id: z.string().trim().optional(),
  consent: z.literal(true),
});

router.post("/register", async (c) => {
  const ip = c.get("clientIp") ?? "unknown";
  await enforceRateLimit(c.env, `register:${ip}`, 5, 3600);

  const input = await parseBody(c, registerSchema);
  const strength = checkPasswordStrength(input.password);
  if (!strength.ok) throw conflict(strength.reason ?? "Mot de passe trop faible.");

  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?")
    .bind(input.email)
    .first<{ id: string }>();
  if (existing) throw conflict("Un compte existe déjà avec cette adresse e-mail.");

  const role = await c.env.DB.prepare("SELECT id FROM roles WHERE code = 'client'")
    .first<{ id: string }>();
  if (!role) throw conflict("Rôle client indisponible. Contactez l'administrateur.");

  const userId = newId("usr");
  const clientId = newId("cli");
  const passwordHash = await hashPassword(input.password, c.env.AUTH_PEPPER ?? "");
  const timestamp = nowIso();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id, email, phone, password_hash, full_name, role_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    ).bind(
      userId,
      input.email,
      input.phone,
      passwordHash,
      input.full_name,
      role.id,
      timestamp,
      timestamp,
    ),
    c.env.DB.prepare(
      `INSERT INTO clients (id, reference, user_id, kind, full_name, phone, email, address_line, locality_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'individual', ?, ?, ?, ?, ?, 'active', ?, ?)`,
    ).bind(
      clientId,
      newReference("client"),
      userId,
      input.full_name,
      input.phone,
      input.email,
      input.address_line ?? null,
      input.locality_id ?? null,
      timestamp,
      timestamp,
    ),
  ]);

  const session = await createSession(c.env, userId, c.req.raw);
  applySessionCookies(c, session.token, session.csrfToken, session.expiresAt);
  await audit(c, { action: "auth.register", entityType: "user", entityId: userId });

  await requestEmailVerification(c.env, { id: userId, email: input.email, full_name: input.full_name }, ip);

  return c.json(
    {
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
      ...(isCrossOriginClient(c) ? { token: session.token } : {}),
    },
    201,
  );
});

async function requestEmailVerification(
  env: Env,
  user: { id: string; email: string; full_name: string },
  ip: string | null,
): Promise<"sent" | "queued" | "failed"> {
  const { token } = await issueEmailToken(env, user.id, "verify_email", ip);
  const url = `${env.PUBLIC_BASE_URL.replace(/\/$/, "")}/verifier-email?token=${token}`;
  const paragraphs = [
    `Bonjour ${user.full_name},`,
    "Confirmez votre adresse e-mail pour sécuriser votre compte ZEINANGE et recevoir les informations sur vos prestations.",
    "Ce lien est valable 48 heures et ne peut être utilisé qu'une fois.",
  ];
  return sendMail(env, {
    to: user.email,
    subject: "Confirmez votre adresse e-mail — ZEINANGE",
    text: plainText(paragraphs, { label: "Confirmer mon adresse", url }),
    html: renderLayout("Confirmez votre adresse e-mail", paragraphs, {
      label: "Confirmer mon adresse",
      url,
    }),
    template: "verify_email",
    metadata: { user_id: user.id },
  });
}

router.post("/email/verify/request", async (c) => {
  const auth = c.get("auth");
  if (!auth) throw unauthorized();
  if (requiresCsrf(c) && !(await verifyCsrf(c))) throw forbidden("Jeton CSRF invalide.");
  await enforceRateLimit(c.env, `verify-email:${auth.user.id}`, 3, 3600);

  if (auth.user.status !== "active") throw forbidden("Ce compte n'est pas actif.");

  const status = await requestEmailVerification(
    c.env,
    { id: auth.user.id, email: auth.user.email, full_name: auth.user.full_name },
    c.get("clientIp") ?? null,
  );
  await audit(c, { action: "auth.verify_email_requested", entityType: "user", entityId: auth.user.id });
  return c.json({ ok: true, delivery: status });
});

const tokenSchema = z.object({ token: z.string().trim().min(20).max(200) });

router.post("/email/verify/confirm", async (c) => {
  const ip = c.get("clientIp") ?? "unknown";
  await enforceRateLimit(c.env, `verify-confirm:${ip}`, 20, 900);
  const input = await parseBody(c, tokenSchema);

  const consumed = await consumeEmailToken(c.env, input.token, "verify_email");
  if (!consumed) throw badRequest("Lien de vérification invalide ou expiré.");

  await c.env.DB.prepare("UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?")
    .bind(nowIso(), nowIso(), consumed.userId)
    .run();
  await audit(c, {
    action: "auth.email_verified",
    entityType: "user",
    entityId: consumed.userId,
  });
  return c.json({ ok: true });
});

router.post("/password/forgot", async (c) => {
  const ip = c.get("clientIp") ?? "unknown";
  await enforceRateLimit(c.env, `forgot-ip:${ip}`, 10, 3600);
  const input = await parseBody(c, z.object({ email: z.string().trim().toLowerCase().email() }));
  await enforceRateLimit(c.env, `forgot-account:${input.email}`, 3, 3600);

  const user = await c.env.DB.prepare(
    "SELECT id, email, full_name, status FROM users WHERE email = ?",
  )
    .bind(input.email)
    .first<{ id: string; email: string; full_name: string; status: string }>();

  // Réponse identique dans tous les cas : aucune indication sur l'existence du compte.
  if (user && user.status === "active") {
    const { token } = await issueEmailToken(c.env, user.id, "reset_password", ip);
    const url = `${c.env.PUBLIC_BASE_URL.replace(/\/$/, "")}/reinitialiser-mot-de-passe?token=${token}`;
    const paragraphs = [
      `Bonjour ${user.full_name},`,
      "Une réinitialisation du mot de passe de votre compte ZEINANGE a été demandée.",
      "Ce lien est valable 1 heure et ne peut être utilisé qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.",
    ];
    await sendMail(c.env, {
      to: user.email,
      subject: "Réinitialisation de votre mot de passe — ZEINANGE",
      text: plainText(paragraphs, { label: "Choisir un nouveau mot de passe", url }),
      html: renderLayout("Réinitialisation de votre mot de passe", paragraphs, {
        label: "Choisir un nouveau mot de passe",
        url,
      }),
      template: "reset_password",
      metadata: { user_id: user.id },
    });
    await audit(c, {
      action: "auth.password_reset_requested",
      entityType: "user",
      entityId: user.id,
    });
  } else {
    await audit(c, { action: "auth.password_reset_requested", metadata: { email: input.email, found: false } });
  }

  return c.json({ ok: true });
});

const resetSchema = z.object({
  token: z.string().trim().min(20).max(200),
  new_password: z.string().min(1).max(200),
});

router.post("/password/reset", async (c) => {
  const ip = c.get("clientIp") ?? "unknown";
  await enforceRateLimit(c.env, `reset-ip:${ip}`, 10, 3600);
  const input = await parseBody(c, resetSchema);

  const strength = checkPasswordStrength(input.new_password);
  if (!strength.ok) throw conflict(strength.reason ?? "Mot de passe trop faible.");

  const consumed = await consumeEmailToken(c.env, input.token, "reset_password");
  if (!consumed) throw badRequest("Lien de réinitialisation invalide ou expiré.");

  await c.env.DB.prepare(
    `UPDATE users
        SET password_hash = ?, must_change_password = 0, failed_login_count = 0,
            locked_until = NULL, updated_at = ?
      WHERE id = ?`,
  )
    .bind(await hashPassword(input.new_password, c.env.AUTH_PEPPER ?? ""), nowIso(), consumed.userId)
    .run();

  await revokeUserSessions(c.env, consumed.userId);
  await audit(c, {
    action: "auth.password_reset",
    entityType: "user",
    entityId: consumed.userId,
  });
  return c.json({ ok: true });
});

router.get("/me", async (c) => {
  const auth = c.get("auth");
  if (!auth) return c.json({ authenticated: false }, 200);

  const agency = auth.user.agency_id
    ? await c.env.DB.prepare("SELECT id, code, name, region_id FROM agencies WHERE id = ?")
        .bind(auth.user.agency_id)
        .first<Record<string, unknown>>()
    : null;

  const worker = await c.env.DB.prepare(
    "SELECT id, worker_kind, status, headline, skills, qualifications FROM worker_profiles WHERE user_id = ?",
  )
    .bind(auth.user.id)
    .first<Record<string, unknown>>();

  const client = await c.env.DB.prepare("SELECT id, reference FROM clients WHERE user_id = ?")
    .bind(auth.user.id)
    .first<Record<string, unknown>>();

  const verification = await c.env.DB.prepare("SELECT email_verified_at FROM users WHERE id = ?")
    .bind(auth.user.id)
    .first<{ email_verified_at: string | null }>();

  return c.json({
    authenticated: true,
    user: auth.user,
    email_verified_at: verification?.email_verified_at ?? null,
    permissions: [...auth.permissions].sort(),
    agency,
    worker_profile: worker,
    client_profile: client,
  });
});

const passwordSchema = z.object({
  current_password: z.string().min(1).max(200),
  new_password: z.string().min(1).max(200),
});

router.post("/password", async (c) => {
  const auth = c.get("auth");
  if (!auth) throw unauthorized();
  if (requiresCsrf(c) && !(await verifyCsrf(c))) throw forbidden("Jeton CSRF invalide.");
  const input = await parseBody(c, passwordSchema);

  const row = await c.env.DB.prepare("SELECT password_hash FROM users WHERE id = ?")
    .bind(auth.user.id)
    .first<{ password_hash: string | null }>();
  const valid = await verifyPassword(input.current_password, row?.password_hash ?? null, c.env.AUTH_PEPPER ?? "");
  if (!valid) throw unauthorized("Mot de passe actuel incorrect.");

  const strength = checkPasswordStrength(input.new_password);
  if (!strength.ok) throw conflict(strength.reason ?? "Mot de passe trop faible.");

  await c.env.DB.prepare(
    "UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?",
  )
    .bind(await hashPassword(input.new_password, c.env.AUTH_PEPPER ?? ""), nowIso(), auth.user.id)
    .run();

  await revokeUserSessions(c.env, auth.user.id, auth.session_id);
  await audit(c, { action: "auth.password_changed", entityType: "user", entityId: auth.user.id });
  return c.json({ ok: true });
});

const profileSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30).optional(),
});

router.patch("/profile", async (c) => {
  const auth = c.get("auth");
  if (!auth) throw unauthorized();
  if (requiresCsrf(c) && !(await verifyCsrf(c))) throw forbidden("Jeton CSRF invalide.");
  const input = await parseBody(c, profileSchema);
  await c.env.DB.prepare("UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?")
    .bind(input.full_name, input.phone ?? null, nowIso(), auth.user.id)
    .run();
  await audit(c, { action: "auth.profile_updated", entityType: "user", entityId: auth.user.id });
  return c.json({ ok: true });
});

const bootstrapSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  full_name: z.string().trim().min(2).max(120),
  password: z.string().min(1).max(200),
});

/**
 * Création du premier super administrateur. Nécessite le secret SETUP_TOKEN
 * et ne fonctionne que si aucun super administrateur n'existe.
 */
router.post("/bootstrap", async (c) => {
  const token = c.req.header("x-setup-token");
  if (!c.env.SETUP_TOKEN) {
    throw forbidden("Le jeton d'installation n'est pas configuré sur ce déploiement.");
  }
  if (!token || token !== c.env.SETUP_TOKEN) {
    await audit(c, { action: "auth.bootstrap_failed" });
    throw forbidden("Jeton d'installation invalide.");
  }

  const existing = await c.env.DB.prepare(
    "SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'super_admin' LIMIT 1",
  ).first<{ id: string }>();
  if (existing) throw conflict("Un super administrateur existe déjà.");

  const input = await parseBody(c, bootstrapSchema);
  const strength = checkPasswordStrength(input.password);
  if (!strength.ok) throw conflict(strength.reason ?? "Mot de passe trop faible.");

  const role = await c.env.DB.prepare("SELECT id FROM roles WHERE code = 'super_admin'")
    .first<{ id: string }>();
  if (!role) throw conflict("Rôles non initialisés : appliquez les migrations.");

  const userId = newId("usr");
  await c.env.DB.prepare(
    `INSERT INTO users (id, email, phone, password_hash, full_name, role_id, status, created_at, updated_at)
     VALUES (?, ?, NULL, ?, ?, ?, 'active', ?, ?)`,
  )
    .bind(
      userId,
      input.email,
      await hashPassword(input.password, c.env.AUTH_PEPPER ?? ""),
      input.full_name,
      role.id,
      nowIso(),
      nowIso(),
    )
    .run();

  await audit(c, { action: "auth.bootstrap", entityType: "user", entityId: userId });
  return c.json({ ok: true, user_id: userId }, 201);
});

export default router;
