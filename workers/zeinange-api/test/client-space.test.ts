import { beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapSuperAdmin,
  call,
  createAgency,
  registerClient,
  serviceIdBySlug,
  type ClientSession,
  type Session,
} from "./helpers";

let admin: Session;
let clientA: ClientSession;
let clientB: ClientSession;
let serviceId: string;

function inDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

beforeAll(async () => {
  admin = await bootstrapSuperAdmin();
  await createAgency(admin);
  clientA = await registerClient({
    email: "awa@zeinange.test",
    full_name: "Awa Moussa",
    phone: "+22790005001",
  });
  clientB = await registerClient({
    email: "binta@zeinange.test",
    full_name: "Binta Ali",
    phone: "+22790005002",
  });
  serviceId = await serviceIdBySlug("accompagnement-personnes-agees");
});

describe("landing page et catalogue publics", () => {
  it("sert le catalogue et la configuration sans compte", async () => {
    const catalogue = await call("/api/public/catalog");
    expect(catalogue.status).toBe(200);
    expect(catalogue.data.categories.length).toBeGreaterThan(0);

    const detail = await call("/api/public/catalog/accompagnement-personnes-agees");
    expect(detail.status).toBe(200);
    expect(detail.data.service.name).toBeTruthy();

    const config = await call("/api/public/config");
    expect(config.status).toBe(200);
  });
});

describe("demande de prestation authentifiée", () => {
  it("refuse une demande sans session", async () => {
    const response = await call("/api/requests", {
      method: "POST",
      body: { service_id: serviceId, details: "Sans compte" },
    });
    expect(response.status).toBe(401);
  });

  it("rattache la demande au compte connecté et la rend consultable", async () => {
    const created = await call("/api/requests", {
      method: "POST",
      session: clientA,
      body: {
        service_id: serviceId,
        beneficiary_name: "Mamane Moussa",
        locality_id: "loc_zinder",
        address_line: "Quartier Birni, Zinder",
        details: "Présence trois fois par semaine.",
      },
    });
    expect(created.status).toBe(201);
    expect(created.data.reference).toMatch(/^ZEI-DEM-/);

    const list = await call("/api/requests", { session: clientA });
    expect(list.status).toBe(200);
    const mine = list.data.items.find((item: any) => item.reference === created.data.reference);
    expect(mine).toBeTruthy();
    expect(mine.status).toBe("submitted");

    const detail = await call(`/api/requests/${created.data.id}`, { session: clientA });
    expect(detail.status).toBe(200);
    expect(detail.data.request.beneficiary_name).toBe("Mamane Moussa");

    const notifications = await call("/api/notifications", { session: clientA });
    expect(notifications.data.items.some((item: any) => item.type === "request.received")).toBe(true);
  });

  it("refuse un dossier client imposé par le navigateur", async () => {
    const response = await call("/api/requests", {
      method: "POST",
      session: clientA,
      body: { service_id: serviceId, client_id: clientB.clientId, details: "Usurpation" },
    });
    expect(response.status).toBe(403);
  });
});

describe("cloisonnement des données entre clients", () => {
  it("interdit la lecture d'une demande, d'une prestation et d'une facture d'un autre client", async () => {
    const request = await call("/api/requests", {
      method: "POST",
      session: clientA,
      body: { service_id: serviceId, details: "Dossier privé A" },
    });
    expect(request.status).toBe(201);

    const booking = await call("/api/bookings", {
      method: "POST",
      session: admin,
      body: {
        client_id: clientA.clientId,
        service_id: serviceId,
        scheduled_start_at: inDays(1),
        price_amount: 15000,
      },
    });
    expect(booking.status).toBe(201);

    const invoice = await call("/api/invoices", {
      method: "POST",
      session: admin,
      body: {
        client_id: clientA.clientId,
        booking_id: booking.data.id,
        items: [{ label: "Accompagnement", quantity: 1, unit_price: 15000 }],
        due_at: inDays(3),
      },
    });
    expect(invoice.status).toBe(201);

    expect((await call(`/api/requests/${request.data.id}`, { session: clientB })).status).toBe(404);
    expect((await call(`/api/bookings/${booking.data.id}`, { session: clientB })).status).toBe(404);
    expect((await call(`/api/invoices/${invoice.data.id}`, { session: clientB })).status).toBe(404);

    const otherRequests = await call("/api/requests", { session: clientB });
    expect(otherRequests.data.items.some((item: any) => item.id === request.data.id)).toBe(false);

    const otherBookings = await call("/api/bookings", { session: clientB });
    expect(otherBookings.data.items.some((item: any) => item.id === booking.data.id)).toBe(false);

    const otherInvoices = await call("/api/invoices", { session: clientB });
    expect(otherInvoices.data.items.some((item: any) => item.id === invoice.data.id)).toBe(false);
  });
});

describe("alertes et échéances du client", () => {
  it("signale une prestation proche et une facture à échoir, une seule fois", async () => {
    const booking = await call("/api/bookings", {
      method: "POST",
      session: admin,
      body: {
        client_id: clientA.clientId,
        service_id: serviceId,
        scheduled_start_at: inDays(1),
        recurrence: "Mensuel",
        price_amount: 20000,
      },
    });
    expect(booking.status).toBe(201);
    const confirm = await call(`/api/bookings/${booking.data.id}`, {
      method: "PATCH",
      session: admin,
      body: { status: "confirmed" },
    });
    expect(confirm.status).toBe(200);

    const invoice = await call("/api/invoices", {
      method: "POST",
      session: admin,
      body: {
        client_id: clientA.clientId,
        booking_id: booking.data.id,
        items: [{ label: "Accompagnement mensuel", quantity: 1, unit_price: 20000 }],
        due_at: inDays(3),
      },
    });
    expect(invoice.status).toBe(201);
    await call(`/api/invoices/${invoice.data.id}`, {
      method: "PATCH",
      session: admin,
      body: { status: "issued" },
    });

    const first = await call("/api/me/alerts", { session: clientA });
    expect(first.status).toBe(200);
    const types = first.data.alerts.map((alert: any) => alert.type);
    expect(types).toContain("booking_reminder");
    expect(types).toContain("invoice_due_soon");

    const before = await call("/api/notifications", { session: clientA });
    const second = await call("/api/me/alerts", { session: clientA });
    const after = await call("/api/notifications", { session: clientA });

    expect(second.data.alerts.length).toBe(first.data.alerts.length);
    expect(after.data.items.length).toBe(before.data.items.length);
  });

  it("n'invente aucune échéance pour un client sans prestation ni facture", async () => {
    const response = await call("/api/me/alerts", { session: clientB });
    expect(response.status).toBe(200);
    expect(response.data.alerts).toEqual([]);
    expect(response.data.due_invoices).toEqual([]);
  });
});
