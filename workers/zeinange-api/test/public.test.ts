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
    expect(response.data.flags.security_service_enabled).toBe(false);
    expect(JSON.stringify(response.data)).not.toContain("AUTH_PEPPER");
    expect(JSON.stringify(response.data)).not.toContain("sms");
  });

  it("sert le catalogue actif et masque le service de sécurité non ouvert", async () => {
    const response = await call("/api/public/catalog");
    expect(response.status).toBe(200);

    const slugs = response.data.categories.flatMap((category: any) =>
      category.services.map((service: any) => service.slug),
    );
    expect(slugs).toContain("accompagnement-personnes-agees");
    expect(slugs).toContain("garde-malade");
    expect(slugs).not.toContain("agent-securite-domicile");

    const categorySlugs = response.data.categories.map((category: any) => category.slug);
    expect(categorySlugs).not.toContain("agent-securite-domicile");
    expect(
      response.data.categories.every((category: any) => category.services.length > 0),
    ).toBe(true);
  });

  it("renvoie 404 sur une prestation non publiée et sur une prestation inexistante", async () => {
    const hidden = await call("/api/public/catalog/agent-securite-domicile");
    expect(hidden.status).toBe(404);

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

  it("accepte une demande publique, notifie et la rend visible en administration", async () => {
    await bootstrapSuperAdmin();
    const admin = await call("/api/auth/login", {
      method: "POST",
      body: { email: "direction@zeinange.test", password: "MotDePasse2026!" },
    });
    const session = {
      cookie: (admin.res.headers as unknown as { getSetCookie: () => string[] })
        .getSetCookie()
        .map((value: string) => value.split(";")[0])
        .join("; "),
      csrf: admin.data.csrfToken,
    };

    const submission = await call("/api/public/requests", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.10.0.1" },
      body: {
        service_slug: "accompagnement-personnes-agees",
        contact_name: "Famille Sani",
        contact_phone: "+22790000222",
        locality_id: "loc_zinder",
        address_line: "Quartier Birni, Zinder",
        beneficiary_name: "Mamane Sani",
        details: "Besoin d'une présence trois fois par semaine.",
        consent: true,
      },
    });
    expect(submission.status).toBe(201);
    expect(submission.data.reference).toMatch(/^ZEI-DEM-/);

    const list = await call("/api/requests", { session });
    expect(list.status).toBe(200);
    expect(list.data.items.some((item: any) => item.reference === submission.data.reference)).toBe(true);

    const notifications = await call("/api/notifications", { session });
    expect(notifications.data.items.some((item: any) => item.type === "request.created")).toBe(true);

    const detail = await call(`/api/requests/${submission.data.request_id}`, { session });
    expect(detail.status).toBe(200);
    expect(detail.data.request.beneficiary_name).toBe("Mamane Sani");
  });

  it("refuse une demande sans consentement explicite", async () => {
    const response = await call("/api/public/requests", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.10.0.2" },
      body: {
        service_slug: "aide-domicile-bien-etre",
        contact_name: "Test Sans Consentement",
        contact_phone: "+22790000333",
        consent: false,
      },
    });
    expect(response.status).toBe(422);
  });

  it("refuse une demande pour le service de sécurité non ouvert", async () => {
    const response = await call("/api/public/requests", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.10.0.3" },
      body: {
        service_slug: "agent-securite-domicile",
        contact_name: "Client Sécurité",
        contact_phone: "+22790000444",
        consent: true,
      },
    });
    expect(response.status).toBe(409);
  });

  it("refuse une demande pour une prestation inexistante", async () => {
    const response = await call("/api/public/requests", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.10.0.4" },
      body: {
        service_slug: "prestation-inexistante",
        contact_name: "Client Inconnu",
        contact_phone: "+22790000555",
        consent: true,
      },
    });
    expect(response.status).toBe(409);
  });
});
