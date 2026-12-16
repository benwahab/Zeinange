export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details: FieldError[] | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function parse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text();

  if (!response.ok) {
    const body = payload as { message?: string; details?: FieldError[] } | null;
    throw new ApiError(
      response.status,
      body?.message ?? "Une erreur est survenue. Réessayez.",
      body?.details ?? null,
    );
  }
  return payload as T;
}

interface SendOptions {
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  form?: FormData;
}

async function send<T>(path: string, options: SendOptions = {}): Promise<T> {
  const method = options.method ?? "POST";
  const headers: Record<string, string> = { Accept: "application/json" };
  const csrf = readCookie("zei_csrf");
  if (csrf) headers["X-CSRF-Token"] = csrf;

  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const response = await fetch(`/api${path}`, {
    method,
    headers,
    body,
    credentials: "same-origin",
  });
  return parse<T>(response);
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`/api${path}`, {
    headers: { Accept: "application/json" },
    credentials: "same-origin",
  });
  return parse<T>(response);
}

export const api = {
  get,
  post: <T>(path: string, body?: unknown) => send<T>(path, { method: "POST", body }),
  patch: <T>(path: string, body?: unknown) => send<T>(path, { method: "PATCH", body }),
  put: <T>(path: string, body?: unknown) => send<T>(path, { method: "PUT", body }),
  delete: <T>(path: string) => send<T>(path, { method: "DELETE" }),
  upload: <T>(path: string, form: FormData) => send<T>(path, { method: "POST", form }),
  download: async (path: string, fileName: string) => {
    const response = await fetch(`/api${path}`, { credentials: "same-origin" });
    if (!response.ok) throw new ApiError(response.status, "Téléchargement impossible.");
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.details?.length) {
      return `${error.message} (${error.details.map((detail) => detail.message).join(", ")})`;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "Erreur inattendue.";
}
