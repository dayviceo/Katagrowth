// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

/**
 * Exportação CSV do Financeiro (P0 2026-12-17).
 * Sessão do Manager obrigatória; tenant sempre da sessão (nunca de
 * parâmetro). kind=orders|entries, period + start/end personalizado.
 * Leitura exaustiva sem teto: o arquivo soma o período inteiro.
 */
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import {
  FINANCE_PERIODS,
  parseCustomRange,
  periodRange,
  spDateKey,
  type FinancePeriod,
} from "@/modules/finance/calc";
import { entriesCsv, ordersCsv } from "@/modules/finance/export";
import { listFinanceEntries, listFinanceOrders } from "@/modules/finance/service";

export async function GET(request: Request) {
  const manager = await requireManager();
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") === "entries" ? "entries" : "orders";
  const rawPeriod = url.searchParams.get("period") ?? "month";
  const period: FinancePeriod = FINANCE_PERIODS.some((p) => p.value === rawPeriod)
    ? (rawPeriod as FinancePeriod)
    : "month";
  const custom = parseCustomRange(
    url.searchParams.get("start") ?? undefined,
    url.searchParams.get("end") ?? undefined,
  );
  if (period === "custom" && !custom) {
    return new Response("Período personalizado inválido.", { status: 400 });
  }
  const range = periodRange(period, new Date(), custom);
  const client = createSessionClient();
  const csv =
    kind === "orders"
      ? ordersCsv(
          (await listFinanceOrders(client, manager.tenantId, range)).filter((o) => {
            const key = spDateKey(new Date(o.created_at));
            return key >= range.start && key <= range.end;
          }),
        )
      : entriesCsv(await listFinanceEntries(client, manager.tenantId, range));
  const filename = `katagrowth-${kind === "orders" ? "pedidos" : "lancamentos"}-${range.start}-a-${range.end}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
