import { describe, expect, it } from "vitest";
import { PBKDF2_MAX_ITERATIONS, hashPassword, verifyPassword } from "../src/lib/crypto";

describe("dérivation des mots de passe", () => {
  it("reste sous le plafond PBKDF2 accepté par Cloudflare en production", async () => {
    const stored = await hashPassword("MotDePasse2026!", "poivre");
    const iterations = Number.parseInt(stored.split("$")[2] ?? "", 10);
    expect(iterations).toBeGreaterThanOrEqual(100_000);
    expect(iterations).toBeLessThanOrEqual(PBKDF2_MAX_ITERATIONS);
  });

  it("vérifie un mot de passe correct et rejette un mauvais", async () => {
    const stored = await hashPassword("MotDePasse2026!", "poivre");
    expect(await verifyPassword("MotDePasse2026!", stored, "poivre")).toBe(true);
    expect(await verifyPassword("MotDePasse2026!", stored, "autre-poivre")).toBe(false);
    expect(await verifyPassword("MotDePasse2027!", stored, "poivre")).toBe(false);
  });
});
