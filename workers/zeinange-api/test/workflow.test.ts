import { beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapSuperAdmin,
  call,
  createAgency,
  createClient,
  createWorker,
  login,
  verifyWorker,
  type Session,
} from "./helpers";

const PASSWORD = "MotDePasse2026!";

let admin: Session;
let worker: Session;
let clientId: string;
let bookingId: string;
let assignmentId: string;
let interventionId: string;
let invoiceId: string;

describe("parcours métier complet : demande → devis → réservation → intervention → facturation", () => {
  beforeAll(async () => {
    admin = await bootstrapSuperAdmin();
    const agency = await createAgency(admin);
    clientId = await createClient(admin, { full_name: "Cliente Fatima", agency_id: agency });
    const created = await createWorker(admin, {
      email: "hadiza@zeinange.test",
      full_name: "Hadiza Intervenante",
      agency_id: agency,
    });
    await verifyWorker(admin, created.id);
    worker = await login("hadiza@zeinange.test", created.password);
  });

  it("crée une demande, l'instruit et établit un devis", async () => {
    const request = await call("/api/requests", {
      method: "POST",
      session: admin,
      body: {
        service_id: "svc_garde",
        client_id: clientId,
        contact_name: "Cliente Fatima",
        contact_phone: "+22790002001",
        preferred_start_at: "2027-02-01T08:00:00.000Z",
        details: "Garde-malade non médicale de jour.",
      },
    });
    expect(request.status).toBe(201);

    const review = await call(`/api/requests/${request.data.id}/status`, {
      method: "PATCH",
      session: admin,
      body: { status: "under_review" },
    });
    expect(review.status).toBe(200);

    const quote = await call("/api/quotes", {
      method: "POST",
      session: admin,
      body: {
        client_id: clientId,
        service_request_id: request.data.id,
        valid_until: "2027-01-31",
        items: [
          { label: "Forfait 10 visites", quantity: 10, unit_price: 5000 },
          { label: "Déplacement", quantity: 1, unit_price: 2000 },
        ],
      },
    });
    expect(quote.status).toBe(201);
    expect(quote.data.total).toBe(52000);

    const requestDetail = await call(`/api/requests/${request.data.id}`, { session: admin });
    expect(requestDetail.data.request.status).toBe("quoted");
    expect(requestDetail.data.quotes).toHaveLength(1);

    const sent = await call(`/api/quotes/${quote.data.id}`, {
      method: "PATCH",
      session: admin,
      body: { status: "sent" },
    });
    expect(sent.status).toBe(200);

    const accepted = await call(`/api/quotes/${quote.data.id}`, {
      method: "PATCH",
      session: admin,
      body: { status: "accepted" },
    });
    expect(accepted.status).toBe(200);

    const afterAccept = await call(`/api/requests/${request.data.id}`, { session: admin });
    expect(afterAccept.data.request.status).toBe("accepted");

    const converted = await call(`/api/requests/${request.data.id}/convert`, {
      method: "POST",
      session: admin,
      body: { scheduled_start_at: "2027-02-01T08:00:00.000Z", price_amount: 52000 },
    });
    expect(converted.status).toBe(201);
    bookingId = converted.data.booking_id;
  });

  it("refuse une transition de statut interdite", async () => {
    const response = await call(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      session: admin,
      body: { status: "completed" },
    });
    expect(response.status).toBe(409);
  });

  it("affecte un intervenant vérifié et crée l'intervention", async () => {
    const candidates = await call(`/api/bookings/${bookingId}/candidates`, { session: admin });
    expect(candidates.status).toBe(200);
    expect(candidates.data.items).toHaveLength(1);
    expect(candidates.data.items[0].verification_status).toBe("verified");

    const assignment = await call(`/api/bookings/${bookingId}/assignments`, {
      method: "POST",
      session: admin,
      body: { worker_user_id: candidates.data.items[0].id },
    });
    expect(assignment.status).toBe(201);
    assignmentId = assignment.data.id;

    const detail = await call(`/api/bookings/${bookingId}`, { session: admin });
    expect(detail.data.booking.status).toBe("assigned");
    expect(detail.data.intervention.status).toBe("scheduled");
    interventionId = detail.data.intervention.id;

    const notifications = await call("/api/notifications", { session: worker });
    expect(notifications.data.items.some((item: any) => item.type === "assignment.proposed")).toBe(true);
  });

  it("permet à l'intervenant d'accepter, pointer l'arrivée, saisir un compte rendu et clôturer", async () => {
    const accept = await call(`/api/assignments/${assignmentId}`, {
      method: "PATCH",
      session: worker,
      body: { status: "accepted" },
    });
    expect(accept.status).toBe(200);

    const checkIn = await call(`/api/interventions/${interventionId}/check-in`, {
      method: "POST",
      session: worker,
      body: { note: "Arrivée au domicile à 08h05." },
    });
    expect(checkIn.status).toBe(200);

    const report = await call(`/api/interventions/${interventionId}/reports`, {
      method: "POST",
      session: worker,
      body: { summary: "Journée calme, patient bien hydraté.", observations: "Aucun incident." },
    });
    expect(report.status).toBe(201);

    const checkOut = await call(`/api/interventions/${interventionId}/check-out`, {
      method: "POST",
      session: worker,
      body: { note: "Fin de service à 18h00." },
    });
    expect(checkOut.status).toBe(200);

    const detail = await call(`/api/bookings/${bookingId}`, { session: admin });
    expect(detail.data.booking.status).toBe("completed");
    expect(detail.data.intervention.status).toBe("completed");
    expect(detail.data.reports).toHaveLength(1);
    expect(detail.data.reports[0].author_name).toBe("Hadiza Intervenante");
  });

  it("empêche une double prise de service", async () => {
    const response = await call(`/api/interventions/${interventionId}/check-in`, {
      method: "POST",
      session: worker,
      body: {},
    });
    expect(response.status).toBe(409);
  });

  it("facture la prestation et enregistre les paiements", async () => {
    const invoice = await call("/api/invoices", {
      method: "POST",
      session: admin,
      body: {
        client_id: clientId,
        booking_id: bookingId,
        items: [{ label: "Prestation garde-malade", quantity: 1, unit_price: 52000 }],
        due_at: "2027-02-15",
      },
    });
    expect(invoice.status).toBe(201);
    expect(invoice.data.total).toBe(52000);
    invoiceId = invoice.data.id;

    const early = await call(`/api/invoices/${invoiceId}/payments`, {
      method: "POST",
      session: admin,
      body: { amount: 1000, method: "cash" },
    });
    expect(early.status).toBe(409);

    const issued = await call(`/api/invoices/${invoiceId}`, {
      method: "PATCH",
      session: admin,
      body: { status: "issued" },
    });
    expect(issued.status).toBe(200);

    const partial = await call(`/api/invoices/${invoiceId}/payments`, {
      method: "POST",
      session: admin,
      body: { amount: 20000, method: "mobile_money", external_reference: "MM-001" },
    });
    expect(partial.status).toBe(201);
    expect(partial.data.status).toBe("partially_paid");

    const balance = await call(`/api/invoices/${invoiceId}/payments`, {
      method: "POST",
      session: admin,
      body: { amount: 32000, method: "cash" },
    });
    expect(balance.data.status).toBe("paid");

    const summary = await call("/api/finance/summary", { session: admin });
    expect(summary.data.collected).toBe(52000);
    expect(summary.data.outstanding).toBe(0);
  });

  it("permet au client de consulter sa facture et de noter la prestation", async () => {
    const portal = await call(`/api/clients/${clientId}/portal`, {
      method: "POST",
      session: admin,
      body: { email: "fatima.portail@zeinange.test", password: PASSWORD },
    });
    expect(portal.status).toBe(201);

    const clientSession = await login("fatima.portail@zeinange.test", PASSWORD);

    const invoices = await call("/api/invoices", { session: clientSession });
    expect(invoices.status).toBe(200);
    expect(invoices.data.items).toHaveLength(1);
    expect(invoices.data.items[0].reference).toContain("FAC");

    const evaluation = await call(`/api/bookings/${bookingId}/evaluation`, {
      method: "POST",
      session: clientSession,
      body: { rating: 5, comment: "Intervenante ponctuelle et attentive." },
    });
    expect(evaluation.status).toBe(201);

    const duplicate = await call(`/api/bookings/${bookingId}/evaluation`, {
      method: "POST",
      session: clientSession,
      body: { rating: 4 },
    });
    expect(duplicate.status).toBe(409);
  });

  it("trace l'ensemble du parcours dans le journal d'activité", async () => {
    const audit = await call("/api/admin/audit?entity_type=intervention", { session: admin });
    expect(audit.status).toBe(200);
    const interventionActions = audit.data.items.map((item: any) => item.action);
    expect(interventionActions).toContain("intervention.check_in");
    expect(interventionActions).toContain("intervention.check_out");

    const financial = await call("/api/admin/audit", { session: admin });
    const actions = financial.data.items.map((item: any) => item.action);
    for (const expected of [
      "quote.created",
      "request.converted",
      "assignment.created",
      "invoice.created",
      "payment.recorded",
      "report.created",
      "settings.updated",
    ].filter((action) => action !== "settings.updated")) {
      expect(actions).toContain(expected);
    }

    const payment = financial.data.items.find((item: any) => item.action === "payment.recorded");
    expect(payment.metadata.amount).toBeGreaterThan(0);
  });

  it("calcule les indicateurs du tableau de bord", async () => {
    const stats = await call("/api/admin/stats", { session: admin });
    expect(stats.status).toBe(200);
    expect(stats.data.clients).toBe(1);
    expect(stats.data.verified_workers).toBe(1);
    expect(stats.data.bookings_by_status.completed).toBe(1);
    expect(stats.data.finance.collected).toBe(52000);
  });
});

describe("qualification d'une demande sans dossier client", () => {
  it("crée le dossier client depuis la demande puis permet le devis et la conversion", async () => {
    const services = await call("/api/catalog/services", { session: admin });
    const service = (services.data.items as { id: string; slug: string }[]).find(
      (item) => item.slug === "accompagnement-perinatal",
    );
    expect(service).toBeDefined();

    const created = await call("/api/requests", {
      method: "POST",
      session: admin,
      body: {
        service_id: service!.id,
        contact_name: "Famille Harouna",
        contact_phone: "+22790005001",
        locality_id: "loc_zinder",
        address_line: "Quartier Zawara, Zinder",
        details: "Accompagnement après accouchement.",
      },
    });
    expect(created.status).toBe(201);
    const requestId = created.data.id as string;

    const beforeQualification = await call(`/api/requests/${requestId}/convert`, {
      method: "POST",
      session: admin,
      body: { scheduled_start_at: "2027-03-01T09:00:00.000Z" },
    });
    expect(beforeQualification.status).toBe(409);

    const qualification = await call(`/api/requests/${requestId}/qualify`, {
      method: "POST",
      session: admin,
      body: {},
    });
    expect(qualification.status).toBe(201);

    const duplicate = await call(`/api/requests/${requestId}/qualify`, {
      method: "POST",
      session: admin,
      body: {},
    });
    expect(duplicate.status).toBe(409);

    const detail = await call(`/api/requests/${requestId}`, { session: admin });
    expect(detail.data.request.client_id).toBe(qualification.data.client_id);
    expect(detail.data.request.client_name).toBe("Famille Harouna");

    const quote = await call("/api/quotes", {
      method: "POST",
      session: admin,
      body: {
        client_id: qualification.data.client_id,
        service_request_id: requestId,
        items: [{ label: "Accompagnement périnatal — 5 visites", quantity: 5, unit_price: 4000 }],
      },
    });
    expect(quote.status).toBe(201);
    expect(quote.data.total).toBe(20000);

    await call(`/api/quotes/${quote.data.id}`, {
      method: "PATCH",
      session: admin,
      body: { status: "accepted" },
    });

    const conversion = await call(`/api/requests/${requestId}/convert`, {
      method: "POST",
      session: admin,
      body: { scheduled_start_at: "2027-03-01T09:00:00.000Z", price_amount: 20000 },
    });
    expect(conversion.status).toBe(201);
    expect(conversion.data.reference).toMatch(/^ZEI-RES-/);
  });
});
