/**
 * analytics - servico de dominio (Fase 3: dashboard geral do DAYVI MASTER).
 * Agregacoes calculadas em codigo a partir de leituras com RLS de admin.
 * Nenhum numero e inventado: tudo vem do banco; quando nao ha registros,
 * as telas mostram estado vazio.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface DomainEventRow {
  id: string;
  type: string;
  tenant_id: string | null;
  payload: Record<string, unknown>;
  delivery_status: string;
  created_at: string;
}

export async function listRecentDomainEvents(client: SupabaseClient, limit = 10): Promise<DomainEventRow[]> {
  const { data, error } = await client
    .from("domain_events")
    .select("id, type, tenant_id, payload, delivery_status, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Falha ao listar eventos: ${error.message}`);
  return (data ?? []) as DomainEventRow[];
}

/** Contagem simples por valor de um campo (ex.: status). */
export function countBy<T>(rows: T[], field: keyof T & string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const key = String(row[field]);
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}
