import { describe, expect, it } from "vitest";
import { bootstrapSuperAdmin, call, login } from "./helpers";

describe("authentification", () => {
  it("refuse la création du premier administrateur sans jeton d'installation", async () => {
    const response = await call("/api/auth/bootstrap", {
      method: "POST",
      body: { email: "pirate@zeinange.test", full_name: "Pirate", password: "MotDePasse2026!" },
    });
    expect(response.status).toBe(403);
  });

  it("crée le premier super administrateur avec le jeton, puis refuse un second bootstrap", async () => {
    const first = await call("/api/auth/bootstrap", {
      method: "POST",
      headers: { "x-setup-token": "test-setup-token" },
      body: { email: "direction@zeinange.test", full_name: "Direction ZEINANGE", password: "MotDePasse2026!" },
    });
    expect(first.status).toBe(201);

    const second = await call("/api/auth/bootstrap", {
      method: "POST",
      headers: { "x-setup-token": "test-setup-token" },
      body: { email: "autre@zeinange.test", full_name: "Autre", password: "MotDePasse2026!" },
    });
    expect(second.status).toBe(409);
  });

  it("refuse un mot de passe incorrect", async () => {
    const response = await call("/api/auth/login", {
      method: "POST",
      body: { email: "direction@zeinange.test", password: "MauvaisMotDePasse1" },
    });
    expect(response.status).toBe(401);
  });

  it("ouvre une session et retourne les permissions du rôle", async () => {
    const session = await login("direction@zeinange.test", "MotDePasse2026!");
    const me = await call("/api/auth/me", { session });
    expect(me.status).toBe(200);
    expect(me.data.authenticated).toBe(true);
    expect(me.data.user.role_code).toBe("super_admin");
    expect(me.data.permissions).toContain("settings.write");
  });

  it("rejette une écriture sans jeton CSRF", async () => {
    const session = await login("direction@zeinange.test", "MotDePasse2026!");
    const response = await call("/api/clients", {
      method: "POST",
      session: { cookie: session.cookie, csrf: "" },
      body: { full_name: "Client Sans CSRF" },
    });
    expect(response.status).toBe(403);
  });

  it("refuse une session sans cookie", async () => {
    const response = await call("/api/clients");
    expect(response.status).toBe(401);
  });

  it("ferme la session à la déconnexion", async () => {
    const session = await login("direction@zeinange.test", "MotDePasse2026!");
    const logout = await call("/api/auth/logout", { method: "POST", session });
    expect(logout.status).toBe(200);
    const me = await call("/api/auth/me", { session });
    expect(me.data.authenticated).toBe(false);
  });

  it("permet à un client de créer un compte et de consulter son espace", async () => {
    const email = "cliente.inscription@zeinange.test";
    const register = await call("/api/auth/register", {
      method: "POST",
      body: {
        full_name: "Cliente Inscription",
        email,
        phone: "+22790000123",
        password: "MotDePasse2026!",
        consent: true,
      },
    });
    expect(register.status).toBe(201);

    const session = await login(email, "MotDePasse2026!");
    const me = await call("/api/auth/me", { session });
    expect(me.data.user.role_code).toBe("client");
    expect(me.data.client_profile.id).toBeTruthy();

    const overview = await call("/api/me/overview", { session });
    expect(overview.status).toBe(200);
    expect(overview.data.role).toBe("client");

    const clients = await call("/api/clients", { session });
    expect(clients.status).toBe(403);
  });
});
