import { beforeAll, describe, expect, it } from "vitest";
import {
  bootstrapSuperAdmin,
  call,
  createAgency,
  createClient,
  createUser,
  createWorker,
  login,
  verifyWorker,
  type Session,
} from "./helpers";

let admin: Session;
let managerA: Session;
let managerB: Session;
let workerA: Session;
let workerAId: string;
let workerBId: string;
let clientAId: string;
let clientBId: string;
let beneficiaryAId: string;
let clientPortal: Session;
let bookingA: any;
let bookingB: any;

const PASSWORD = "MotDePasse2026!";

beforeAll(async () => {
  admin = await bootstrapSuperAdmin();

  const agencyA = await createAgency(admin, "Agence Zinder", "ZND");
  const agencyB = await createAgency(admin, "Agence Niamey", "NIM");

  await createUser(admin, {
    email: "manager.a@zeinange.test",
    full_name: "Responsable Zinder",
    role_code: "agency_manager",
    password: PASSWORD,
    agency_id: agencyA,
  });
  await createUser(admin, {
    email: "manager.b@zeinange.test",
    full_name: "Responsable Niamey",
    role_code: "agency_manager",
    password: PASSWORD,
    agency_id: agencyB,
  });

  const createdWorkerA = await createWorker(admin, {
    email: "intervenante.a@zeinange.test",
    full_name: "Hadiza A",
    agency_id: agencyA,
  });
  const createdWorkerB = await createWorker(admin, {
    email: "intervenant.b@zeinange.test",
    full_name: "Moussa B",
    worker_kind: "independent",
    agency_id: agencyB,
  });
  workerAId = createdWorkerA.id;
  workerBId = createdWorkerB.id;
  await verifyWorker(admin, createdWorkerA.id);
  await verifyWorker(admin, createdWorkerB.id);

  managerA = await login("manager.a@zeinange.test", PASSWORD);
  managerB = await login("manager.b@zeinange.test", PASSWORD);
  workerA = await login("intervenante.a@zeinange.test", createdWorkerA.password);

  clientAId = await createClient(admin, {
    full_name: "Cliente Zinder",
    phone: "+22790001001",
    agency_id: agencyA,
  });
  clientBId = await createClient(admin, {
    full_name: "Cliente Niamey",
    phone: "+22790001002",
    agency_id: agencyB,
  });

  const beneficiary = await call("/api/beneficiaries", {
    method: "POST",
    session: managerA,
    body: {
      client_id: clientAId,
      full_name: "Mamane Zinder",
      relationship: "père",
      health_notes: "Traitement quotidien, mobilité réduite",
      address_line: "Quartier Birni, Zinder",
    },
  });
  expect(beneficiary.status).toBe(201);
  beneficiaryAId = beneficiary.data.id;

  bookingA = await call("/api/bookings", {
    method: "POST",
    session: managerA,
    body: {
      client_id: clientAId,
      service_id: "svc_agees",
      scheduled_start_at: "2027-01-10T09:00:00.000Z",
    },
  });
  expect(bookingA.status).toBe(201);

  bookingB = await call("/api/bookings", {
    method: "POST",
    session: managerB,
    body: {
      client_id: clientBId,
      service_id: "svc_aide",
      scheduled_start_at: "2027-01-11T09:00:00.000Z",
    },
  });
  expect(bookingB.status).toBe(201);

  const assignmentA = await call(`/api/bookings/${bookingA.data.id}/assignments`, {
    method: "POST",
    session: managerA,
    body: { worker_user_id: workerAId },
  });
  expect(assignmentA.status).toBe(201);

  const assignmentB = await call(`/api/bookings/${bookingB.data.id}/assignments`, {
    method: "POST",
    session: managerB,
    body: { worker_user_id: workerBId },
  });
  expect(assignmentB.status).toBe(201);

  await call("/api/auth/register", {
    method: "POST",
    body: {
      full_name: "Cliente Portail",
      email: "cliente.portail@zeinange.test",
      phone: "+22790001003",
      password: PASSWORD,
      consent: true,
    },
  });
  clientPortal = await login("cliente.portail@zeinange.test", PASSWORD);
});

describe("cloisonnement des données et permissions", () => {
  it("limite la liste des clients au périmètre de l'agence", async () => {
    const listA = await call("/api/clients", { session: managerA });
    expect(listA.status).toBe(200);
    expect(listA.data.items).toHaveLength(1);
    expect(listA.data.items[0].full_name).toBe("Cliente Zinder");

    const listB = await call("/api/clients", { session: managerB });
    expect(listB.data.items).toHaveLength(1);
    expect(listB.data.items[0].full_name).toBe("Cliente Niamey");

    const listAdmin = await call("/api/clients", { session: admin });
    const adminNames = listAdmin.data.items.map((item: any) => item.full_name);
    expect(adminNames).toContain("Cliente Zinder");
    expect(adminNames).toContain("Cliente Niamey");
  });

  it("empêche un responsable d'agence d'ouvrir un dossier d'une autre agence", async () => {
    const response = await call(`/api/clients/${clientBId}`, { session: managerA });
    expect(response.status).toBe(404);
  });

  it("empêche un intervenant d'accéder aux demandes et aux utilisateurs", async () => {
    expect((await call("/api/requests", { session: workerA })).status).toBe(403);
    expect((await call("/api/users", { session: workerA })).status).toBe(403);
    expect((await call("/api/admin/audit", { session: workerA })).status).toBe(403);
    expect((await call("/api/agencies", { session: workerA })).status).toBe(403);
  });

  it("masque les données sensibles des bénéficiaires aux intervenants", async () => {
    const managerView = await call("/api/beneficiaries", { session: managerA });
    expect(managerView.data.sensitive_fields).toBe(true);
    expect(managerView.data.items[0].health_notes).toContain("Traitement");

    const workerView = await call(`/api/beneficiaries/${beneficiaryAId}`, { session: workerA });
    expect(workerView.status).toBe(200);
    expect(workerView.data.sensitive_fields).toBe(false);
    expect(workerView.data.beneficiary.health_notes).toBeNull();
    expect(workerView.data.beneficiary.address_line).toBeNull();

    const workerPatch = await call(`/api/beneficiaries/${beneficiaryAId}`, {
      method: "PATCH",
      session: workerA,
      body: { health_notes: "modification non autorisée" },
    });
    expect(workerPatch.status).toBe(403);
  });

  it("n'expose que les interventions affectées à l'intervenant", async () => {
    const interventions = await call("/api/interventions", { session: workerA });
    expect(interventions.status).toBe(200);
    expect(interventions.data.items).toHaveLength(1);
    expect(interventions.data.items[0].client_name).toBe("Cliente Zinder");

    const bookings = await call("/api/bookings", { session: workerA });
    expect(bookings.data.items).toHaveLength(1);
    expect(bookings.data.items[0].reference).toBe(bookingA.data.reference);

    const foreignBooking = await call(`/api/bookings/${bookingB.data.id}`, { session: workerA });
    expect(foreignBooking.status).toBe(404);
  });

  it("empêche un responsable d'agence de créer une agence", async () => {
    const response = await call("/api/agencies", {
      method: "POST",
      session: managerA,
      body: { code: "XXX", name: "Agence interdite", region_id: "reg_dosso" },
    });
    expect(response.status).toBe(403);
  });

  it("n'expose au client que ses propres données", async () => {
    expect((await call("/api/clients", { session: clientPortal })).status).toBe(403);
    expect((await call("/api/users", { session: clientPortal })).status).toBe(403);
    expect((await call("/api/workers", { session: clientPortal })).status).toBe(403);

    const bookings = await call("/api/bookings", { session: clientPortal });
    expect(bookings.status).toBe(200);
    expect(bookings.data.items).toHaveLength(0);

    const own = await call("/api/auth/me", { session: clientPortal });
    expect(own.data.user.role_code).toBe("client");
  });

  it("refuse toute requête non authentifiée sur les routes internes", async () => {
    for (const path of ["/api/clients", "/api/bookings", "/api/users", "/api/admin/stats"]) {
      expect((await call(path)).status).toBe(401);
    }
  });

  it("journalise les actions sensibles", async () => {
    const audit = await call("/api/admin/audit?action=assignment.created", { session: admin });
    expect(audit.status).toBe(200);
    expect(audit.data.items.length).toBeGreaterThan(0);
    expect(audit.data.items.map((item: any) => item.actor_email)).toContain("manager.a@zeinange.test");
    expect(audit.data.items[0].entity_type).toBe("assignment");
  });
});
