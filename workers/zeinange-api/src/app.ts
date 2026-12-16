import { Hono, type Context } from "hono";
import type { AppEnv, Env } from "./env";
import { ApiError, forbidden } from "./lib/http";
import { authenticate, requiresCsrf, verifyCsrf } from "./lib/session";
import authRoutes from "./routes/auth";
import publicRoutes from "./routes/public";
import catalogRoutes from "./routes/catalog";
import requestRoutes from "./routes/requests";
import quoteRoutes from "./routes/quotes";
import interventionRoutes from "./routes/interventions";
import workerRoutes from "./routes/workers";
import userRoutes from "./routes/users";
import agencyRoutes from "./routes/agencies";
import bookingRoutes from "./routes/bookings";
import peopleRoutes from "./routes/people";

import documentRoutes from "./routes/documents";
import notificationRoutes from "./routes/notifications";
import financeRoutes from "./routes/finance";
import adminRoutes from "./routes/admin";
import meRoutes from "./routes/me";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function allowedOrigins(env: Env, requestUrl: string): string[] {
  const self = new URL(requestUrl).origin;
  const extra = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return [self, ...extra];
}

function securityHeaders(headers: Headers, url: URL) {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  );
  if (url.protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
}

function cacheControlFor(pathname: string): string {
  if (pathname.startsWith("/assets/") || pathname.startsWith("/icons/")) {
    return "public, max-age=31536000, immutable";
  }
  if (pathname === "/sw.js" || pathname === "/offline.html" || pathname.endsWith(".webmanifest")) {
    return "no-cache";
  }
  return "public, max-age=0, must-revalidate";
}

const STATIC_PREFIXES = ["/assets/", "/icons/"];
const FILE_EXTENSION = /\.[a-z0-9]{2,12}$/i;

/** Requête de fichier (script, style, image, manifeste…) par opposition à une navigation. */
export function isStaticRequest(pathname: string): boolean {
  return STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) || FILE_EXTENSION.test(pathname);
}

/**
 * Sert la PWA depuis le binding ASSETS en réappliquant les en-têtes de sécurité :
 * les réponses d'assets ont des en-têtes immuables et n'héritent pas de `securityHeaders`.
 * Seules les navigations retombent sur index.html : un fichier absent doit rester un 404,
 * sinon un HTML est mis en cache à la place d'un script avec `immutable` pendant un an.
 */
async function serveAsset(c: Context<AppEnv>): Promise<Response> {
  const url = new URL(c.req.url);
  const isRead = c.req.method === "GET" || c.req.method === "HEAD";
  const staticRequest = isStaticRequest(url.pathname);
  let response = await c.env.ASSETS.fetch(c.req.raw);

  const acceptsHtml = (c.req.header("accept") ?? "").includes("text/html");
  if (!staticRequest && isRead && acceptsHtml && (response.status === 404 || response.status === 405)) {
    response = await c.env.ASSETS.fetch(
      new Request(new URL("/index.html", url).toString(), { method: c.req.method, headers: c.req.raw.headers }),
    );
  }

  const headers = new Headers(response.headers);
  securityHeaders(headers, url);
  headers.set("Cache-Control", response.status === 404 ? "no-store" : cacheControlFor(url.pathname));
  headers.set("X-Request-Id", c.get("requestId"));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    c.set("requestId", crypto.randomUUID());
    const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
    c.set("clientIp", c.req.header("cf-connecting-ip") ?? forwarded ?? "unknown");
    c.set("auth", null);
    await next();
  });

  // CORS maîtrisé : même origine + origines explicitement autorisées (Capacitor, domaine propre).
  app.use("/api/*", async (c, next) => {
    const origin = c.req.header("origin");
    const allowed = allowedOrigins(c.env, c.req.url);
    if (origin && allowed.includes(origin)) {
      c.header("Access-Control-Allow-Origin", origin);
      c.header("Vary", "Origin");
      c.header("Access-Control-Allow-Credentials", "true");
      c.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      c.header(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-CSRF-Token, X-Setup-Token",
      );
      c.header("Access-Control-Max-Age", "600");
    }
    if (c.req.method === "OPTIONS") return c.body(null, 204);
    await next();
  });

  app.use("/api/*", async (c, next) => {
    const auth = await authenticate(c.req.raw, c.env);
    c.set("auth", auth);

    if (MUTATING.has(c.req.method)) {
      const origin = c.req.header("origin");
      if (origin && !allowedOrigins(c.env, c.req.url).includes(origin)) {
        throw forbidden("Origine non autorisée.");
      }
      if (auth && requiresCsrf(c) && !(await verifyCsrf(c))) {
        throw forbidden("Jeton CSRF absent ou invalide.");
      }
    }
    await next();
  });

  app.use("*", async (c, next) => {
    await next();
    securityHeaders(c.res.headers, new URL(c.req.url));
    c.header("X-Request-Id", c.get("requestId"));
  });

  app.get("/api/health", async (c) => {
    let database = "ok";
    try {
      await c.env.DB.prepare("SELECT 1").first();
    } catch {
      database = "error";
    }
    return c.json({
      service: "ZEINANGE API",
      status: database === "ok" ? "ok" : "degraded",
      database,
      environment: c.env.APP_ENV ?? "unknown",
      time: new Date().toISOString(),
    });
  });

  app.route("/api/public", publicRoutes);
  app.route("/api/auth", authRoutes);
  app.route("/api/admin", adminRoutes);
  app.route("/api/me", meRoutes);
  app.route("/api", catalogRoutes);
  app.route("/api", requestRoutes);
  app.route("/api", quoteRoutes);
  app.route("/api", bookingRoutes);
  app.route("/api", interventionRoutes);
  app.route("/api", peopleRoutes);
  app.route("/api", workerRoutes);
  app.route("/api", userRoutes);
  app.route("/api", agencyRoutes);
  app.route("/api", documentRoutes);
  app.route("/api", notificationRoutes);
  app.route("/api", financeRoutes);

  app.notFound((c) => {
    if (c.req.path.startsWith("/api/")) {
      return c.json({ error: "not_found", message: "Cette route n'existe pas." }, 404);
    }
    return serveAsset(c);
  });

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json(
        {
          error: error.code,
          message: error.message,
          details: error.details ?? null,
          request_id: c.get("requestId"),
        },
        error.status as never,
      );
    }
    console.error("unhandled_error", c.get("requestId"), error);
    return c.json(
      {
        error: "internal_error",
        message: "Une erreur interne est survenue.",
        request_id: c.get("requestId"),
      },
      500,
    );
  });

  return app;
}
