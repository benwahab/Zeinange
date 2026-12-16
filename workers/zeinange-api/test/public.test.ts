import { describe, expect, it } from "vitest";
import { bootstrapSuperAdmin, call } from "./helpers";

describe("site public", () => {
  it("expose un point de santé avec base de données disponible", async () => {
    const response = await call("/api/health");
    expect(response.status).toBe(200);
    expect(response.data.status).toBe("ok");
    expect(response.data.database).toBe("ok");
  });

  it("publie la configuration publique sans secret", async () => {
    const response = await call("/api/public/config");
    expect(response.status).toBe(200);
    expect(response.data.app).toBe("ZEINANGE");
    expect(response.data.flags.catalogue_published).toBe(true);
    expect(JSON.stringify(response.data)).not.toContain("AUTH_PEPPER");
    expect(JSON.stringify(response.data)).not.toContain("sms");
  });

  it("sert le catalogue actif, service de sécurité à domicile compris", async () => {
    const response = await call("/api/public/catalog");
    expect(response.status).toBe(200);

    const slugs = response.data.categories.flatMap((category: any) =>
      category.services.map((service: any) => service.slug),
    );
    expect(slugs).toContain("accompagnement-personnes-agees");
    expect(slugs).toContain("garde-malade");
    expect(slugs).toContain("agent-securite-domicile");

    const categorySlugs = response.data.categories.map((category: any) => category.slug);
    expect(categorySlugs).toContain("agent-securite-domicile");
    expect(
      response.data.categories.every((category: any) => category.services.length > 0),
    ).toBe(true);
  });

  it("sert la fiche du service de sécurité et renvoie 404 sur une prestation inexistante", async () => {
    const security = await call("/api/public/catalog/agent-securite-domicile");
    expect(security.status).toBe(200);
    expect(security.data.service.requires_regulatory_approval).toBe(1);

    const unknown = await call("/api/public/catalog/prestation-inexistante");
    expect(unknown.status).toBe(404);
  });

  it("expose le territoire (régions et localités)", async () => {
    const response = await call("/api/public/locations");
    expect(response.status).toBe(200);
    const zinder = response.data.regions.find((region: any) => region.name === "Zinder");
    expect(zinder).toBeTruthy();
    expect(zinder.localities.length).toBeGreaterThan(0);
  });

  it("refuse la création d'une demande sans compte client", async () => {
    const response = await call("/api/public/requests", {
      method: "POST",
      body: {
        service_slug: "accompagnement-personnes-agees",
        contact_name: "Famille Sans Compte",
        contact_phone: "+22790000222",
        consent: true,
      },
    });
    expect(response.status).toBe(401);
    expect(response.data.error).toBe("authentication_required");
  });
});
