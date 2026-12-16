import { describe, expect, it } from "vitest";
import { SELF } from "cloudflare:test";
import { isStaticRequest } from "../src/app";

describe("fichiers statiques et repli SPA", () => {
  it("distingue une requête de fichier d'une navigation", () => {
    expect(isStaticRequest("/assets/index-abc123.js")).toBe(true);
    expect(isStaticRequest("/icons/icon-192.png")).toBe(true);
    expect(isStaticRequest("/manifest.webmanifest")).toBe(true);
    expect(isStaticRequest("/espace")).toBe(false);
    expect(isStaticRequest("/services/agent-securite-domicile")).toBe(false);
  });

  it("renvoie un 404 non cachable pour un script absent", async () => {
    const res = await SELF.fetch("https://zeinange.test/assets/inexistant-123456.js");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-type") ?? "").not.toContain("text/html");
  });

  it("renvoie un 404 non cachable pour une icône absente", async () => {
    const res = await SELF.fetch("https://zeinange.test/icons/absente.png");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
