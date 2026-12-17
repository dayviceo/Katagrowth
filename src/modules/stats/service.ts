/** stats/service - leitura exaustiva (sem teto) p/ Estatisticas. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { chunkIds, fetchAllPages } from "@/lib/supabase/paginate";
import { spDateKey } from "@/modules/finance/calc";
import type { StatsOrder, StatusEvent } from "./calc";

export async function listStatsOrders(
  client: SupabaseClient, tenantId: string, range: { start: string; end: string },
): Promise<StatsOrder[]> {
  const since = new Date(Date.parse(`${range.start}T00:00:00Z`) - 86400000).toISOString();
  const until = new Date(Date.parse(`${range.end}T00:00:00Z`) + 2 * 86400000).toISOString();
  const rows = await fetchAllPages<StatsOrder>((from, to) =>
    client.from("orders")
      .select("id, status, fulfillment, total_cents, table_id, rating, rating_comment, rated_at, cancel_reason, cancelled_by, created_at")
      .eq("tenant_id", tenantId).is("deleted_at", null)
      .gte("created_at", since).lt("created_at", until)
      .order("created_at", { ascending: true }).order("id", { ascending: true })
      .range(from, to),
  ).catch((e: Error) => { throw new Error(`Falha ao listar pedidos das estatísticas: ${e.message}`); });
  return rows.filter((o) => {
    const key = spDateKey(new Date(o.created_at));
    return key >= range.start && key <= range.end;
  });
}

export async function listStatusEvents(
  client: SupabaseClient, tenantId: string, orderIds: string[],
): Promise<StatusEvent[]> {
  const out: StatusEvent[] = [];
  for (const ids of chunkIds(orderIds)) {
    out.push(...await fetchAllPages<StatusEvent>((from, to) =>
      client.from("order_status_history")
        .select("order_id, to_status, created_at")
        .eq("tenant_id", tenantId).in("order_id", ids)
        .order("created_at", { ascending: true }).order("id", { ascending: true })
        .range(from, to),
    ).catch((e: Error) => { throw new Error(`Falha ao listar histórico de status: ${e.message}`); }));
  }
  return out;
}
