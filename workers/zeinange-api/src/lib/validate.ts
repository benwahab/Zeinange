import type { Context } from "hono";
import type { z } from "zod";
import { unprocessable } from "./http";

export async function parseBody<S extends z.ZodType>(
  c: Context,
  schema: S,
): Promise<z.output<S>> {
  let payload: unknown;
  try {
    payload = await c.req.json();
  } catch {
    throw unprocessable("Corps de requête JSON invalide.");
  }
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw unprocessable("Données invalides.", formatIssues(result.error.issues));
  }
  return result.data;
}

export function parseQuery<S extends z.ZodType>(c: Context, schema: S): z.output<S> {
  const url = new URL(c.req.url);
  const raw: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    raw[key] = value;
  });
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw unprocessable("Paramètres invalides.", formatIssues(result.error.issues));
  }
  return result.data;
}

export function formatIssues(issues: { path: (string | number | symbol)[]; message: string }[]) {
  return issues.map((issue) => ({
    field: issue.path.map(String).join(".") || "(racine)",
    message: issue.message,
  }));
}

export function assertOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw unprocessable("Données invalides.", formatIssues(result.error.issues));
  }
  return result.data;
}
