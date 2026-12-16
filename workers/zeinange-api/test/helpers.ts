import { SELF } from "cloudflare:test";

export interface Session {
  cookie: string;
  csrf: string;
}

export interface ApiResponse<T = any> {
  status: number;
  data: T;
  res: Response;
}

export async function call<T = any>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    session?: Session;
    headers?: Record<string, string>;
    form?: FormData;
  } = {},
): Promise<ApiResponse<T>> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  let body: BodyInit | undefined;

  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  if (options.session) {
    headers.cookie = options.session.cookie;
    if (method !== "GET") headers["x-csrf-token"] = options.session.csrf;
  }

  const res = await SELF.fetch(`https://zeinange.test${path}`, { method, headers, body });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, res };
}

function cookieHeader(res: Response): string {
  const headers = res.headers as unknown as { getSetCookie?: () => string[] };
  const raw = headers.getSetCookie?.() ?? [];
  return raw.map((value) => value.split(";")[0]).join("; ");
}

export async function bootstrapSuperAdmin(
  email = "direction@zeinange.test",
  password = "MotDePasse2026!",
): Promise<Session> {
  const response = await call("/api/auth/bootstrap", {
    method: "POST",
    headers: { "x-setup-token": "test-setup-token" },
    body: { email, full_name: "Direction ZEINANGE", password },
  });
  if (response.status !== 201) throw new Error(`bootstrap failed: ${JSON.stringify(response.data)}`);
  return login(email, password);
}

export async function login(email: string, password: string): Promise<Session> {
  const response = await call("/api/auth/login", { method: "POST", body: { email, password } });
  if (response.status !== 200) throw new Error(`login failed: ${JSON.stringify(response.data)}`);
  return { cookie: cookieHeader(response.res), csrf: response.data.csrfToken };
}

export async function createUser(
  admin: Session,
  input: {
    email: string;
    full_name: string;
    role_code: string;
    password: string;
    agency_id?: string;
    phone?: string;
  },
): Promise<string> {
  const response = await call("/api/users", { method: "POST", session: admin, body: input });
  if (response.status !== 201) throw new Error(`createUser failed: ${JSON.stringify(response.data)}`);
  return response.data.id;
}

export async function createAgency(admin: Session, name = "Agence Zinder", code = "ZND"): Promise<string> {
  const response = await call("/api/agencies", {
    method: "POST",
    session: admin,
    body: { code, name, region_id: "reg_zinder", locality_id: "loc_zinder" },
  });
  if (response.status !== 201) throw new Error(`createAgency failed: ${JSON.stringify(response.data)}`);
  return response.data.id;
}

export async function createClient(admin: Session, input: Record<string, unknown> = {}): Promise<string> {
  const response = await call("/api/clients", {
    method: "POST",
    session: admin,
    body: { full_name: "Cliente Aïcha", phone: "+22790000001", locality_id: "loc_zinder", ...input },
  });
  if (response.status !== 201) throw new Error(`createClient failed: ${JSON.stringify(response.data)}`);
  return response.data.id;
}

export async function createWorker(
  admin: Session,
  input: { email: string; full_name: string; worker_kind?: "employee" | "independent"; agency_id?: string } = {
    email: "intervenante@zeinange.test",
    full_name: "Intervenante Hadiza",
  },
): Promise<{ id: string; password: string }> {
  const response = await call("/api/workers", {
    method: "POST",
    session: admin,
    body: { worker_kind: "employee", ...input },
  });
  if (response.status !== 201) throw new Error(`createWorker failed: ${JSON.stringify(response.data)}`);
  return { id: response.data.id, password: response.data.temporary_password };
}

export async function verifyWorker(admin: Session, workerId: string): Promise<void> {
  const response = await call(`/api/workers/${workerId}/verify`, {
    method: "POST",
    session: admin,
    body: { status: "verified" },
  });
  if (response.status !== 200) throw new Error(`verifyWorker failed: ${JSON.stringify(response.data)}`);
}

export interface ClientSession extends Session {
  userId: string;
  clientId: string;
}

/** Crée un compte client par le parcours public d'inscription, puis retourne sa session. */
export async function registerClient(
  input: {
    email: string;
    full_name: string;
    phone: string;
    password?: string;
    address_line?: string;
    locality_id?: string;
  },
): Promise<ClientSession> {
  const password = input.password ?? "MotDePasse2026!";
  const response = await call("/api/auth/register", {
    method: "POST",
    body: {
      email: input.email,
      full_name: input.full_name,
      phone: input.phone,
      password,
      consent: true,
      address_line: input.address_line ?? "Quartier Birni, Zinder",
      locality_id: input.locality_id ?? "loc_zinder",
    },
  });
  if (response.status !== 201) throw new Error(`registerClient failed: ${JSON.stringify(response.data)}`);

  const cookie = ((response.res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie() ?? [])
    .map((value) => value.split(";")[0])
    .join("; ");
  const session: Session = { cookie, csrf: response.data.csrfToken };

  const me = await call("/api/auth/me", { session });
  if (me.status !== 200) throw new Error(`registerClient me failed: ${JSON.stringify(me.data)}`);
  const clientId = me.data.client_profile?.id;
  if (!clientId) throw new Error("registerClient: aucun dossier client créé");
  return { ...session, userId: me.data.user.id, clientId };
}

/** Identifiant d'une prestation publiée, à partir de son slug. */
export async function serviceIdBySlug(slug: string): Promise<string> {
  const response = await call("/api/public/catalog");
  const service = (response.data.categories ?? [])
    .flatMap((category: any) => category.services)
    .find((item: any) => item.slug === slug);
  if (!service) throw new Error(`service introuvable: ${slug}`);
  return service.id;
}
