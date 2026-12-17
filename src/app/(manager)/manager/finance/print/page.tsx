// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL, formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
import {
  CATEGORY_LABELS,
  FINANCE_PERIODS,
  parseCustomRange,
  periodRange,
  periodRangeLabel,
  summarizeFinance,
  type FinancePeriod,
} from "@/modules/finance/calc";
import { listFinanceEntries, listFinanceOrders } from "@/modules/finance/service";
import { PrintButton } from "@/modules/finance/components/PrintButton";

/**
 * Relatório financeiro imprimível (P0 2026-12-17): o navegador
 * imprime ou salva em PDF — sem biblioteca nova. Mesmos números da
 * tela do Financeiro (leitura exaustiva, sem teto).
 */
export default async function FinancePrintPage({
  searchParams,
}: {
  searchParams: { period?: string; start?: string; end?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const period: FinancePeriod = FINANCE_PERIODS.some((p) => p.value === searchParams.period)
    ? (searchParams.period as FinancePeriod)
    : "month";
  const custom = parseCustomRange(searchParams.start, searchParams.end);
  const now = new Date();
  const range = periodRange(period, now, custom);
  const [orders, entries] = await Promise.all([
    listFinanceOrders(client, manager.tenantId, range),
    listFinanceEntries(client, manager.tenantId, range),
  ]);
  const s = summarizeFinance(orders, entries, period, now, custom);
  const periodEntries = entries.filter((e) => e.entry_date >= range.start && e.entry_date <= range.end);

  return (
    <div className="flex flex-col gap-5 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/manager/finance?period=${period}`} className="kg-chip kg-btn-secondary gap-1.5">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0" aria-hidden="true">
            <path d="m14 6-6 6 6 6" />
          </svg>
          Voltar ao Financeiro
        </Link>
        <PrintButton />
      </div>

      <header>
        <h1 className="text-2xl font-extrabold text-[var(--kg-text)]">
          Relatório financeiro — {manager.tenant.name}
        </h1>
        <p className="mt-1 text-base text-[var(--kg-muted)]">
          {periodRangeLabel(period, now, custom)}. Estimativa dos pedidos concluídos e lançamentos
          manuais — não é contabilidade.
        </p>
      </header>

      <Card>
        <h2 className="kg-section-title">Resumo do período</h2>
        <ul className="mt-2 flex flex-col gap-1.5 text-base text-[var(--kg-text)]">
          <li className="flex justify-between gap-3"><span>Receita de pedidos concluídos ({s.completedOrders} pedido(s))</span><strong>{formatBRL(s.orderRevenueCents)}</strong></li>
          <li className="flex justify-between gap-3"><span>Outras receitas lançadas</span><strong>{formatBRL(s.otherIncomeCents)}</strong></li>
          <li className="flex justify-between gap-3"><span>Despesas lançadas ({s.expenseEntriesCount} lançamento(s))</span><strong>{formatBRL(s.expensesCents)}</strong></li>
          <li className="flex justify-between gap-3 border-t border-[var(--kg-border)] pt-2"><span>Resultado do período</span><strong>{formatBRL(s.resultCents)}</strong></li>
          <li className="flex justify-between gap-3"><span>Ticket médio</span><strong>{formatBRL(s.ticketMedioCents)}</strong></li>
        </ul>
      </Card>

      <Card>
        <h2 className="kg-section-title">Fechamento de caixa — por forma de pagamento</h2>
        <ul className="mt-2 flex flex-col gap-1.5 text-base text-[var(--kg-text)]">
          {s.revenueByPayment.map((p) => (
            <li key={p.method} className="flex justify-between gap-3">
              <span>{p.label} ({p.orders} pedido(s))</span>
              <strong>{formatBRL(p.totalCents)}</strong>
            </li>
          ))}
          <li className="flex justify-between gap-3 border-t border-[var(--kg-border)] pt-2">
            <span>Total conferido com a receita de pedidos</span>
            <strong>{formatBRL(s.revenueByPayment.reduce((n, p) => n + p.totalCents, 0))}</strong>
          </li>
        </ul>
        {s.dailyPayment.length > 0 && (
          <>
            <h3 className="mt-4 text-base font-bold text-[var(--kg-text)]">Por dia</h3>
            <ul className="mt-1 flex flex-col text-base text-[var(--kg-text)]">
              {s.dailyPayment.map((d) => (
                <li key={d.date} className="flex flex-wrap justify-between gap-3 border-b border-[var(--kg-border)] py-2 last:border-0">
                  <span>{formatDate(d.date)}</span>
                  <span className="text-[var(--kg-muted)]">
                    Pix {formatBRL(d.byMethod.pix)} · Dinheiro {formatBRL(d.byMethod.cash)} · Cartão{" "}
                    {formatBRL(d.byMethod.card)}
                    {d.byMethod.unknown > 0 ? ` · Não informado ${formatBRL(d.byMethod.unknown)}` : ""}
                  </span>
                  <strong>{formatBRL(d.totalCents)}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card>
        <h2 className="kg-section-title">Lançamentos do período</h2>
        {periodEntries.length === 0 ? (
          <p className="mt-2 text-base text-[var(--kg-muted)]">Nenhum lançamento manual no período.</p>
        ) : (
          <ul className="mt-2 flex flex-col text-base text-[var(--kg-text)]">
            {periodEntries.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-3 border-b border-[var(--kg-border)] py-2 last:border-0">
                <span>
                  {formatDate(e.entry_date)} · {e.description}{" "}
                  <span className="text-[var(--kg-muted)]">({CATEGORY_LABELS[e.category] ?? e.category})</span>
                </span>
                <strong>{e.kind === "expense" ? "−" : "+"} {formatBRL(e.amount_cents)}</strong>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
