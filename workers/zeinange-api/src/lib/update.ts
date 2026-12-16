import type { Env } from "../env";
import { nowIso } from "./http";

/**
 * Met à jour uniquement les champs fournis (undefined ignorés) sur une table autorisée.
 * `table` et les colonnes proviennent exclusivement de constantes du code, jamais de l'entrée utilisateur.
 */
export async function applyUpdate(
  env: Env,
  table: string,
  id: string,
  fields: Record<string, unknown>,
  options: { timestampColumn?: string | null; where?: string; params?: unknown[] } = {},
): Promise<boolean> {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  const timestampColumn = options.timestampColumn === undefined ? "updated_at" : options.timestampColumn;
  if (entries.length === 0 && !timestampColumn) return false;

  const assignments = entries.map(([column]) => `${column} = ?`);
  const values = entries.map(([, value]) => value);
  if (timestampColumn) {
    assignments.push(`${timestampColumn} = ?`);
    values.push(nowIso());
  }

  const where = options.where ?? "id = ?";
  const result = await env.DB.prepare(
    `UPDATE ${table} SET ${assignments.join(", ")} WHERE ${where}`,
  )
    .bind(...values, ...(options.params ?? [id]))
    .run();

  return (result.meta?.changes ?? 0) > 0;
}
