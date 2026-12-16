import type { Env } from "../env";

export type SettingsMap = Record<string, string>;

export async function loadSettings(env: Env): Promise<SettingsMap> {
  const result = await env.DB.prepare("SELECT key, value FROM settings").all<{
    key: string;
    value: string | null;
  }>();
  const map: SettingsMap = {};
  for (const row of result.results ?? []) map[row.key] = row.value ?? "";
  return map;
}

export async function getSetting(env: Env, key: string, fallback = ""): Promise<string> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = ?")
    .bind(key)
    .first<{ value: string | null }>();
  return row?.value ?? fallback;
}

const FLAG_ENV: Record<string, keyof Env> = {
  security_service_enabled: "SECURITY_SERVICE_ENABLED",
  catalogue_published: "CATALOGUE_PUBLISHED",
};

/**
 * Un drapeau n'est actif que si la variable d'environnement ET le paramètre en base
 * le sont. La variable d'environnement agit comme coupe-circuit de déploiement.
 */
export async function featureEnabled(env: Env, key: string): Promise<boolean> {
  const envKey = FLAG_ENV[key];
  if (envKey && String(env[envKey] ?? "").toLowerCase() !== "true") return false;
  const value = await getSetting(env, key, "false");
  return value.toLowerCase() === "true";
}

export const SETTINGS_WRITABLE = new Set([
  "security_service_enabled",
  "catalogue_published",
  "support_phone",
  "support_email",
  "legal_company_name",
  "legal_company_address",
  "legal_registration_number",
  "privacy_policy_version",
  "terms_version",
  "booking_min_notice_hours",
  "notifications_email_enabled",
  "notifications_sms_enabled",
  "notifications_web_push_enabled",
  "finance_currency",
  "finance_tax_rate",
]);
