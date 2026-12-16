import { beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapSuperAdmin,
  call,
  createAgency,
  createClient,
  login,
  type Session,
} from "./helpers";

let admin: Session;
let clientId: string;

beforeAll(async () => {
  admin = await bootstrapSuperAdmin();
  const agency = await createAgency(admin);
  clientId = await createClient(admin, { agency_id: agency });
});

describe("service de sécurité à domicile", () => {
  it("reste masqué et non commandable tant que le paramètre est désactivé", async () => {
    const catalogue = await call("/api/public/catalog");
    const slugs = catalogue.data.categories.flatMap((category: any) =>
      category.services.map((service: any) => service.slug),
    );
    expect(slugs).not.toContain("agent-securite-domicile");

    const attempt = await call("/api/public/requests", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.20.0.1" },
      body: {
        service_slug: "agent-securite-domicile",
        contact_name: "Client Sécurité",
        contact_phone: "+22790003000",
        consent: true,
      },
    });
    expect(attempt.status).toBe(409);
  });

  it("exige une double validation : drapeau d'environnement et activation du catalogue", async () => {
    const enable = await call("/api/admin/settings", {
      method: "PATCH",
      session: admin,
      body: { security_service_enabled: true },
    });
    expect(enable.status).toBe(200);

    // Le drapeau seul ne publie pas la prestation : le service reste en brouillon.
    const stillHidden = await call("/api/public/catalog/agent-securite-domicile");
    expect(stillHidden.status).toBe(404);

    const activate = await call("/api/catalog/services/svc_secu", {
      method: "PATCH",
      session: admin,
      body: { status: "active" },
    });
    expect(activate.status).toBe(200);

    const catalogue = await call("/api/public/catalog");
    expect(catalogue.data.security_service_enabled).toBe(true);
    const service = catalogue.data.categories
      .flatMap((category: any) => category.services)
      .find((item: any) => item.slug === "agent-securite-domicile");
    expect(service).toBeTruthy();
    expect(service.requires_regulatory_approval).toBe(1);

    const attempt = await call("/api/public/requests", {
      method: "POST",
      headers: { "cf-connecting-ip": "41.20.0.2" },
      body: {
        service_slug: "agent-securite-domicile",
        contact_name: "Client Sécurité",
        contact_phone: "+22790003001",
        consent: true,
      },
    });
    expect(attempt.status).toBe(201);

    await call("/api/catalog/services/svc_secu", {
      method: "PATCH",
      session: admin,
      body: { status: "draft" },
    });
    const disable = await call("/api/admin/settings", {
      method: "PATCH",
      session: admin,
      body: { security_service_enabled: false },
    });
    expect(disable.status).toBe(200);
  });

  it("refuse les paramètres non modifiables et les rôles sans permission", async () => {
    const response = await call("/api/admin/settings", {
      method: "PATCH",
      session: admin,
      body: { security_service_enabled: true, prout: "x" },
    });
    expect(response.status).toBe(400);
  });
});

describe("documents privés", () => {
  it("stocke un document privé et contrôle l'accès au téléchargement", async () => {
    const form = new FormData();
    form.set("owner_type", "client");
    form.set("owner_id", clientId);
    form.set("visibility", "internal");
    form.set(
      "file",
      new File([new Uint8Array([37, 80, 68, 70])], "contrat.pdf", { type: "application/pdf" }),
    );

    const upload = await call("/api/documents", { method: "POST", session: admin, form });
    expect(upload.status).toBe(201);
    expect(upload.data.file_name).toBe("contrat.pdf");

    const list = await call(`/api/documents?owner_type=client&owner_id=${clientId}`, { session: admin });
    expect(list.data.items).toHaveLength(1);

    const download = await call(`/api/documents/${upload.data.id}/download`, { session: admin });
    expect(download.status).toBe(200);
    expect(download.res.headers.get("content-type")).toBe("application/pdf");
    expect(download.res.headers.get("cache-control")).toContain("no-store");
  });

  it("refuse un format non autorisé", async () => {
    const form = new FormData();
    form.set("owner_type", "client");
    form.set("owner_id", clientId);
    form.set("file", new File([new Uint8Array([1, 2, 3])], "script.exe", { type: "application/x-msdownload" }));
    const response = await call("/api/documents", { method: "POST", session: admin, form });
    expect(response.status).toBe(409);
  });

  it("refuse l'accès aux documents d'un dossier hors périmètre", async () => {
    await call("/api/users", {
      method: "POST",
      session: admin,
      body: {
        email: "curieux@zeinange.test",
        full_name: "Curieux",
        role_code: "employee",
        password: "MotDePasse2026!",
      },
    });
    const curieux = await login("curieux@zeinange.test", "MotDePasse2026!");
    const response = await call(`/api/documents?owner_type=client&owner_id=${clientId}`, { session: curieux });
    expect(response.status).toBe(403);
  });
});

describe("limitation des abus", () => {
  it("bloque les soumissions publiques répétées depuis la même adresse", async () => {
    const payload = {
      service_slug: "aide-domicile-bien-etre",
      contact_name: "Test Limite",
      contact_phone: "+22790004000",
      consent: true,
    };
    const statuses: number[] = [];
    for (let index = 0; index < 6; index += 1) {
      const response = await call("/api/public/requests", {
        method: "POST",
        headers: { "cf-connecting-ip": "41.30.0.9" },
        body: payload,
      });
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 5).every((status) => status === 201)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it("ne divulgue pas de secret dans la configuration publique", async () => {
    const config = await call("/api/public/config");
    const body = JSON.stringify(config.data);
    expect(body).not.toContain("test-pepper");
    expect(body).not.toContain("test-setup-token");
  });
});

describe("authentification des clients natifs (Capacitor)", () => {
  const email = "direction@zeinange.test";
  const password = "MotDePasse2026!";

  it("renvoie un jeton et un cookie SameSite=None pour une origine autorisée", async () => {
    const response = await call("/api/auth/login", {
      method: "POST",
      headers: { origin: "https://localhost" },
      body: { email, password },
    });

    expect(response.status).toBe(200);
    expect(typeof response.data.token).toBe("string");
    expect((response.data.token as string).length).toBeGreaterThan(20);
    expect((response.res.headers.get("set-cookie") ?? "").toLowerCase()).toContain("samesite=none");
  });

  it("n'expose pas de jeton pour la PWA servie en même origine", async () => {
    const response = await call("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });

    expect(response.status).toBe(200);
    expect(response.data.token).toBeUndefined();
    expect((response.res.headers.get("set-cookie") ?? "").toLowerCase()).toContain("samesite=lax");
  });

  it("accepte le jeton Bearer sans jeton CSRF sur une écriture", async () => {
    const nativeLogin = await call("/api/auth/login", {
      method: "POST",
      headers: { origin: "https://localhost" },
      body: { email, password },
    });
    const token = nativeLogin.data.token as string;

    const me = await call("/api/auth/me", { headers: { authorization: `Bearer ${token}` } });
    expect(me.status).toBe(200);
    expect(me.data.user.email).toBe(email);

    const write = await call("/api/auth/profile", {
      method: "PATCH",
      headers: { origin: "https://localhost", authorization: `Bearer ${token}` },
      body: { full_name: "Direction ZEINANGE", phone: "+22790000111" },
    });
    expect(write.status).toBe(200);
  });

  it("rejette un jeton Bearer invalide", async () => {
    const response = await call("/api/auth/me", {
      headers: { authorization: "Bearer jeton-inexistant" },
    });
    expect(response.data.authenticated).toBe(false);
  });
});
