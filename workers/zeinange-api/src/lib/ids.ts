const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}`;
}

const PREFIXES: Record<string, string> = {
  request: "DEM",
  quote: "DEV",
  booking: "RES",
  incident: "INC",
  invoice: "FAC",
  payment: "PAY",
  document: "DOC",
  client: "CLI",
  beneficiary: "BEN",
  complaint: "REC",
};

/** Référence lisible : ZEI-DEM-2026-A1B2C3 */
export function newReference(kind: keyof typeof PREFIXES | string): string {
  const prefix = PREFIXES[kind] ?? kind.slice(0, 3).toUpperCase();
  const year = new Date().getUTCFullYear();
  return `ZEI-${prefix}-${year}-${randomCode(6)}`;
}
