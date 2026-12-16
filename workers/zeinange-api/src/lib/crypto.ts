const encoder = new TextEncoder();

/**
 * Plafond imposé par Cloudflare en production : au-delà de 100 000 itérations,
 * `crypto.subtle.deriveBits` lève un NotSupportedError. 100 000 est donc le maximum
 * utilisable ; toute hausse casserait l'inscription et la connexion en production.
 */
const PBKDF2_ITERATIONS = 100_000;
export const PBKDF2_MAX_ITERATIONS = 100_000;
const PASSWORD_MIN_LENGTH = 10;

export function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return toHex(digest);
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function derive(password: string, salt: Uint8Array, iterations: number, pepper: string) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`${password}${pepper}`),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as unknown as BufferSource, iterations, hash: "SHA-256" },
    keyMaterial,
    256,
  );
}

/** Format : pbkdf2$sha256$<iterations>$<saltHex>$<hashHex> */
export async function hashPassword(password: string, pepper = ""): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const bits = await derive(password, salt, PBKDF2_ITERATIONS, pepper);
  return `pbkdf2$sha256$${PBKDF2_ITERATIONS}$${toHex(salt.buffer)}$${toHex(bits)}`;
}

export async function verifyPassword(
  password: string,
  stored: string | null,
  pepper = "",
): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 5 || parts[0] !== "pbkdf2" || parts[1] !== "sha256") return false;
  const iterations = Number.parseInt(parts[2] ?? "", 10);
  const saltHex = parts[3] ?? "";
  const hashHex = parts[4] ?? "";
  if (!Number.isFinite(iterations) || !saltHex || !hashHex) return false;
  const salt = new Uint8Array(saltHex.match(/.{2}/g)?.map((h) => Number.parseInt(h, 16)) ?? []);
  const bits = await derive(password, salt, iterations, pepper);
  return constantTimeEqual(toHex(bits), hashHex);
}

export interface PasswordCheck {
  ok: boolean;
  reason?: string;
}

export function checkPasswordStrength(password: string): PasswordCheck {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, reason: `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.` };
  }
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/[0-9]/.test(password)) {
    return { ok: false, reason: "Le mot de passe doit contenir au moins une lettre et un chiffre." };
  }
  return { ok: true };
}

export function generateTemporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
