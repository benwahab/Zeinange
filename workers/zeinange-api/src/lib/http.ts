export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, "bad_request", message, details);
export const unauthorized = (message = "Authentification requise.") =>
  new ApiError(401, "unauthorized", message);
export const forbidden = (message = "Accès refusé.") =>
  new ApiError(403, "forbidden", message);
export const notFound = (message = "Ressource introuvable.") =>
  new ApiError(404, "not_found", message);
export const conflict = (message: string, details?: unknown) =>
  new ApiError(409, "conflict", message, details);
export const unprocessable = (message: string, details?: unknown) =>
  new ApiError(422, "validation_error", message, details);
export const tooManyRequests = (message = "Trop de requêtes, réessayez plus tard.") =>
  new ApiError(429, "rate_limited", message);
export const serviceUnavailable = (message: string) =>
  new ApiError(503, "service_unavailable", message);

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export function pagination(url: URL, defaultSize = 20, maxSize = 100) {
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const raw = Number.parseInt(url.searchParams.get("pageSize") ?? String(defaultSize), 10);
  const pageSize = Math.min(maxSize, Math.max(1, Number.isFinite(raw) ? raw : defaultSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function addDays(days: number, from: Date = new Date()): string {
  return new Date(from.getTime() + days * 86_400_000).toISOString();
}
