// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog, MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { formatBRL, formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";
import { ResettableForm } from "@/components/ui/resettable-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  cashFlowProjection,
  dailyBarHeightPercent,
  effectiveDueDate,
  dailyChartBars,
  FINANCE_PERIODS,
  INCOME_CATEGORIES,
  goalContext,
  goalProgressPercent,
  monthRevenueCents,
  parseCustomRange,
  periodRange,
  periodRangeLabel,
  spDateKey,
  summarizeFinance,
  type FinanceEntry,
  type FinanceOrder,
  type FinancePeriod,
} from "@/modules/finance/calc";
import { getLowMarginThreshold, getMonthlyGoal, listCompletedOrdersTotalCents, listFinanceEntries, listFinanceOrders, listPendingEntries, listProductCosts, listRealizedEntriesNetCents } from "@/modules/finance/service";
import { summarizeCmv } from "@/modules/finance/margin";
import { FULFILLMENT_LABELS, ORDER_STATUS_LABELS } from "@/modules/orders/types";
import {
  createFinanceEntryAction,
  deleteFinanceEntryAction,
  setLowMarginThresholdAction,
  setMonthlyGoalAction,
  updateFinanceEntryAction,
} from "@/app/(manager)/manager/finance/actions";

const ERROR_MESSAGES: Record<string, string> = {
  save: "Não foi possível salvar agora. Tente de novo em alguns instantes.",
  confirm: "Para excluir um lançamento, marque a confirmação ao lado do botão.",
  goal: "Meta inválida. Use o formato 10000,00 ou deixe vazio para remover a meta.",
};

function EntryFields({ entry, today }: { entry?: FinanceEntry; today: string }) {
  return (
    <>
      <label className="kg-label w-full min-[480px]:w-40">
        Tipo
        <Select name="kind" defaultValue={entry?.kind ?? "expense"} className="w-full">
          <option value="expense">Despesa</option>
          <option value="income">Outra receita</option>
        </Select>
      </label>
      <label className="kg-label w-full min-[480px]:w-44">
        Data
        <Input name="entry_date" type="date" required defaultValue={entry?.entry_date ?? today} className="w-full" />
      </label>
      <label className="kg-label w-full min-[480px]:w-44">
        Vencimento
        <Input name="due_date" type="date" defaultValue={entry ? effectiveDueDate(entry) : today} className="w-full" />
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-medium text-[var(--kg-text)]">
        <input
          type="checkbox"
          name="paid"
          className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]"
          defaultChecked={entry ? entry.paid_at !== null : true}
        />
        Já foi pago/recebido
      </label>
      <label className="kg-label min-w-0 flex-1 basis-56">
        Descrição
        <Input name="description" required maxLength={160} defaultValue={entry?.description ?? ""} placeholder="Ex.: Compra de insumos" className="w-full" />
      </label>
      <label className="kg-label min-w-0 flex-1 basis-44">
        Categoria
        <Select name="category" defaultValue={entry?.category ?? "insumos"} className="w-full">
          <optgroup label="Despesas">
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
            ))}
          </optgroup>
          <optgroup label="Outras receitas">
            {INCOME_CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
            ))}
          </optgroup>
        </Select>
      </label>
      <label className="kg-label w-full min-[480px]:w-36">
        Valor (R$)
        <Input
          name="amount" required inputMode="decimal" placeholder="0,00" className="w-full"
          defaultValue={entry ? (entry.amount_cents / 100).toFixed(2).replace(".", ",") : ""}
        />
      </label>
    </>
  );
}

/**
 * FOOD MANAGER - Financeiro (2026-12-15).
 * Orcamento e resultado da operação com dados reais: receita de
 * pedidos concluídos + lançamentos manuais. Estimativa operacional,
 * não contabilidade.
 */
export default async function FinancePage({
  searchParams,
}: {
  searchParams: { period?: string; start?: string; end?: string; error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const period: FinancePeriod = FINANCE_PERIODS.some((p) => p.value === searchParams.period)
    ? (searchParams.period as FinancePeriod)
    : "month";
  const now = new Date();
  const today = spDateKey(now);
  const custom = parseCustomRange(searchParams.start, searchParams.end);
  // União período ∪ mês atual (meta), leitura exaustiva sem teto.
  const range = periodRange(period, now, custom);
  const monthRange = periodRange("month", now);
  const fetchRange = {
    start: range.start < monthRange.start ? range.start : monthRange.start,
    end: range.end > monthRange.end ? range.end : monthRange.end,
  };
  const exportQuery = `period=${period}${period === "custom" && custom ? `&start=${custom.start}&end=${custom.end}` : ""}`;

  let orders: FinanceOrder[] = [];
  let entries: FinanceEntry[] = [];
  let goal: number | null = null;
  const warnings: string[] = [];
  // Fluxo 30 dias (0025): abertos ate hoje+30 (com vencidos) + saldo
  // realizado de todo o historico (pedidos concluidos + pagos).
  const horizon30 = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10);
  const [ordersRes, entriesRes, goalRes, costsRes, thresholdRes, pendingRes, realizedNetRes, ordersTotalRes] = await Promise.allSettled([
    listFinanceOrders(client, manager.tenantId, fetchRange),
    listFinanceEntries(client, manager.tenantId, fetchRange),
    getMonthlyGoal(client, manager.tenantId),
    listProductCosts(client, manager.tenantId),
    getLowMarginThreshold(client, manager.tenantId),
    listPendingEntries(client, manager.tenantId, horizon30),
    listRealizedEntriesNetCents(client, manager.tenantId),
    listCompletedOrdersTotalCents(client, manager.tenantId),
  ]);
  if (ordersRes.status === "fulfilled") orders = ordersRes.value;
  else warnings.push("Não foi possível carregar os pedidos para o financeiro agora.");
  if (entriesRes.status === "fulfilled") entries = entriesRes.value;
  else warnings.push("Lançamentos indisponíveis agora: despesas e meta podem não aparecer. Tente de novo em alguns instantes.");
  if (goalRes.status === "fulfilled") goal = goalRes.value;

  const s = summarizeFinance(orders, entries, period, now, custom);
  const periodOrdersOnly = orders.filter((o) => {
    const key = spDateKey(new Date(o.created_at));
    return key >= range.start && key <= range.end;
  });
  const cmv = costsRes.status === "fulfilled" ? summarizeCmv(periodOrdersOnly, costsRes.value) : null;
  // Fluxo projetado so com as tres leituras reais; qualquer falha vira
  // aviso honesto na secao, nunca numero inventado.
  const cashFlow =
    pendingRes.status === "fulfilled" && realizedNetRes.status === "fulfilled" && ordersTotalRes.status === "fulfilled"
      ? cashFlowProjection(
          pendingRes.value,
          now,
          ordersTotalRes.value + realizedNetRes.value,
        )
      : null;
  const marginThreshold = thresholdRes.status === "fulfilled" ? thresholdRes.value : 20;
  const monthRevenue = monthRevenueCents(orders, entries, now);
  const progress = goalProgressPercent(monthRevenue, goal);
  const goalCtx = goalContext(monthRevenue, goal, now);
  // Período longo (ano/personalizado): gráfico agrupa por mês para
  // continuar legível no celular; valores por dia seguem na lista.
  const chartDaily =
    s.dailyRevenue.length > 62
      ? Object.values(
          s.dailyRevenue.reduce<Record<string, { date: string; revenueCents: number }>>((acc, d) => {
            const month = d.date.slice(0, 7);
            acc[month] = acc[month] ?? { date: `${month}-01`, revenueCents: 0 };
            acc[month].revenueCents += d.revenueCents;
            return acc;
          }, {}),
        )
      : s.dailyRevenue;
  const maxDaily = Math.max(1, ...chartDaily.map((d) => d.revenueCents));
  const chartBars = dailyChartBars(chartDaily, today);
  const errorMessage = searchParams.error
    ? ERROR_MESSAGES[searchParams.error] ?? decodeURIComponent(searchParams.error)
    : null;

  return (
    <div className={`${pageIdentityClass("bank")} flex flex-col gap-5 tabular-nums`}>
      <IdentityHeader
        identity="bank"
        title="Financeiro"
        subtitle="Receita, despesas e resultado do período."
      />

      <nav className="flex flex-wrap gap-2" aria-label="Período">
        {FINANCE_PERIODS.map((p) => (
          <Link
            key={p.value}
            href={`/manager/finance?period=${p.value}`}
            aria-current={period === p.value ? "page" : undefined}
            className={`kg-chip ${period === p.value ? "kg-active" : "border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]"}`}
          >
            {p.label}
          </Link>
        ))}
      </nav>
      <p className="-mt-2 text-base font-semibold text-[var(--kg-text)]">
        Mostrando: {periodRangeLabel(period, now, custom)}. Estimativa dos pedidos concluídos e lançamentos
        manuais — não é contabilidade.
      </p>

      {period === "custom" && (
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="period" value="custom" />
          <label className="kg-label">
            De
            <Input name="start" type="date" required defaultValue={custom?.start ?? today} />
          </label>
          <label className="kg-label">
            Até
            <Input name="end" type="date" required defaultValue={custom?.end ?? today} />
          </label>
          <Button type="submit" variant="secondary">Aplicar período</Button>
          {!custom && (
            <span className="text-sm font-semibold text-[var(--kg-status-late-fg)]">
              Escolha as datas para ver o período personalizado.
            </span>
          )}
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        <a href={`/manager/finance/export?kind=orders&${exportQuery}`} className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
          Exportar pedidos (CSV)
        </a>
        <a href={`/manager/finance/export?kind=entries&${exportQuery}`} className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
          Exportar lançamentos (CSV)
        </a>
        <Link href={`/manager/finance/print?${exportQuery}`} className="kg-chip border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]">
          Relatório para imprimir / PDF
        </Link>
      </div>

      {searchParams.saved && !errorMessage && <p className="kg-alert-ok" role="status">Salvo.</p>}
      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}
      {warnings.map((w) => (
        <p key={w} className="kg-alert-warn" role="alert">{w}</p>
      ))}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">Seu cargo ({MEMBER_ROLE_LABELS[manager.role]}) é somente leitura no Financeiro.</p>
      )}

      <div className="kg-rise kg-rise-1 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 [&_.kg-card]:h-full [&_.kg-card]:p-4 sm:[&_.kg-card]:p-5">
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Receita de pedidos concluídos</p>
          <p className="mt-1 break-words text-2xl font-extrabold tracking-tight sm:text-3xl text-[var(--kg-text)]">{formatBRL(s.orderRevenueCents)}</p>
          <p className="mt-1 text-sm text-[var(--kg-muted)]">{s.completedOrders} pedido(s) · ticket médio {formatBRL(s.ticketMedioCents)}</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Outras receitas</p>
          <p className="mt-1 break-words text-2xl font-extrabold tracking-tight sm:text-3xl text-[var(--kg-text)]">{formatBRL(s.otherIncomeCents)}</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-status-late-fg)]">Despesas lançadas</p>
          <p className="mt-1 break-words text-2xl font-extrabold tracking-tight sm:text-3xl text-[var(--kg-text)]">{formatBRL(s.expensesCents)}</p>
          <p className="mt-1 text-sm text-[var(--kg-muted)]">
            {s.expenseEntriesCount > 0
              ? `${s.expenseEntriesCount} lançamento(s) no período`
              : "nenhuma despesa lançada no período"}
          </p>
        </Card>
        <Card className={s.resultCents >= 0 ? "kg-active" : "border-[var(--kg-status-late-dot)] bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]"}>
          <p className="text-xs font-bold uppercase tracking-wide opacity-80">Resultado do período</p>
          <p className="mt-1 break-words text-2xl font-extrabold tracking-tight sm:text-3xl tabular-nums">
            {formatBRL(s.resultCents)}
          </p>
          <p className="mt-1 text-sm font-semibold leading-relaxed opacity-80">
            {s.marginState === "ok" && s.marginPercent !== null
              ? `margem de ${String(s.marginPercent).replace(".", ",")}% sobre a receita`
              : s.marginState === "no-expenses"
                ? "sem despesas lançadas no período — margem não calculada (não é 100%: o custo só não foi lançado)"
                : "sem receita no período"}
          </p>
        </Card>
      </div>

      <Card className="kg-rise kg-rise-2">
        <h2 className="kg-section-title">Fluxo dos próximos 30 dias</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
          Saldo projetado = saldo realizado atual (pedidos concluídos + lançamentos pagos, de todo o
          histórico) + valores previstos até cada vencimento. Previsto não entra nos cards de realizado
          acima. Vencidos e abertos entram primeiro; previsto com vencimento depois de {formatDate(horizon30)} fica de fora desta seção.
        </p>
        {cashFlow === null ? (
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            Fluxo indisponível agora — não foi possível somar os valores previstos. Tente de novo em
            alguns instantes; nenhum número foi inventado.
          </p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Previsto a receber (30 dias)</p>
                <p className="mt-1 break-words text-xl font-extrabold tabular-nums text-[var(--kg-text)]">{formatBRL(cashFlow.forecastIncomeCents)}</p>
                {cashFlow.overdueIncomeCents > 0 && (
                  <p className="mt-1 text-sm font-semibold text-[var(--kg-status-late-fg)]">inclui {formatBRL(cashFlow.overdueIncomeCents)} vencido(s)</p>
                )}
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-status-late-fg)]">Previsto a pagar (30 dias)</p>
                <p className="mt-1 break-words text-xl font-extrabold tabular-nums text-[var(--kg-text)]">{formatBRL(cashFlow.forecastExpenseCents)}</p>
                {cashFlow.overdueExpenseCents > 0 && (
                  <p className="mt-1 text-sm font-semibold text-[var(--kg-status-late-fg)]">inclui {formatBRL(cashFlow.overdueExpenseCents)} vencido(s)</p>
                )}
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Saldo previsto do período</p>
                <p className="mt-1 break-words text-xl font-extrabold tabular-nums text-[var(--kg-text)]">{formatBRL(cashFlow.forecastNetCents)}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--kg-muted)]">Saldo projetado em {formatDate(cashFlow.horizon)}</p>
                <p className="mt-1 break-words text-xl font-extrabold tabular-nums text-[var(--kg-text)]">{formatBRL(cashFlow.projectedEndBalanceCents)}</p>
                <p className="mt-1 text-sm text-[var(--kg-muted)]">realizado atual {formatBRL(cashFlow.realizedBalanceCents)}</p>
              </div>
            </div>
            {cashFlow.items.length === 0 ? (
              <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">
                Nenhuma conta prevista vencendo até {formatDate(cashFlow.horizon)}. Para prever uma
                conta, lance desmarcando “Já foi pago/recebido”.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col text-base text-[var(--kg-text)]">
                {cashFlow.items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kg-border)] py-2 last:border-0">
                    <span className="min-w-0 break-words leading-relaxed">
                      <strong className="tabular-nums">{formatDate(item.dueDate)}</strong>{" "}
                      {item.description}{" "}
                      <span className="text-[var(--kg-muted)]">· {CATEGORY_LABELS[item.category] ?? item.category}</span>{" "}
                      {item.overdue && (
                        <span className="rounded-full bg-[var(--kg-status-late-bg)] px-2 py-0.5 text-xs font-bold text-[var(--kg-status-late-fg)]">Vencido</span>
                      )}
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center gap-2">
                      <strong className={`tabular-nums ${item.kind === "expense" ? "text-[var(--kg-status-late-fg)]" : "text-[var(--kg-text)]"}`}>
                        {item.kind === "expense" ? "−" : "+"} {formatBRL(item.amountCents)}
                      </strong>
                      <span className="text-sm tabular-nums text-[var(--kg-muted)]">projetado {formatBRL(item.projectedBalanceCents)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Card>

      <Card className="kg-rise kg-rise-3">
        <h2 className="kg-section-title">CMV — custo dos pratos vendidos</h2>
        {cmv === null || cmv.itemsTotal === 0 ? (
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            Dados insuficientes: nenhum item vendido no período ou custos indisponíveis agora.
            Cadastre o custo no produto (Cardápio) para o CMV aparecer — custo não cadastrado nunca é inventado.
          </p>
        ) : cmv.cmvPercent === null ? (
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            Nenhum dos {cmv.itemsTotal} item(ns) vendidos tem custo cadastrado. Cadastre o custo
            dos pratos no Cardápio para ver margem e CMV de verdade.
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-1 text-base leading-relaxed text-[var(--kg-text)]">
            <p className="text-2xl font-extrabold tabular-nums">
              CMV {String(cmv.cmvPercent).replace(".", ",")}%
              <span className="ml-2 text-base font-semibold text-[var(--kg-muted)]">
                {formatBRL(cmv.knownCostCents)} de custo sobre {formatBRL(cmv.coveredRevenueCents)} de itens com custo
              </span>
            </p>
            <p className="font-semibold text-[var(--kg-muted)]">
              Cobertura: {String(cmv.coveragePercent ?? 0).replace(".", ",")}% da receita de itens
              ({cmv.itemsWithCost} de {cmv.itemsTotal} itens) tem custo cadastrado.
              {cmv.coveragePercent !== null && cmv.coveragePercent < 100
                ? " O restante fica fora do CMV até o custo ser cadastrado."
                : ""}
              {" "}Usa o custo atual do cadastro, não o da época da venda.
            </p>
          </div>
        )}
        {canWrite && (
          <form action={setLowMarginThresholdAction} className="mt-4 flex flex-wrap items-end gap-2">
            <input type="hidden" name="period" value={period} />
            <label className="kg-label w-56">
              Alertar margem abaixo de (%)
              <Input name="threshold" type="number" min={0} max={100} required defaultValue={marginThreshold} className="w-full" />
            </label>
            <Button type="submit" variant="secondary">Salvar limiar</Button>
            <span className="text-sm font-semibold text-[var(--kg-muted)]">Vale para o alerta de margem baixa no Cardápio.</span>
          </form>
        )}
      </Card>

      <Card className="kg-rise kg-rise-3">
        <h2 className="kg-section-title">Meta mensal de receita</h2>
        {goal ? (
          <>
            <p className="mt-1 text-base text-[var(--kg-muted)]">
              <strong className="text-[var(--kg-text)]">{formatBRL(monthRevenue)}</strong> de <strong className="text-[var(--kg-text)]">{formatBRL(goal)}</strong> neste mês ({String(progress ?? 0).replace(".", ",")}%)
            </p>
            <div className="mt-3 h-3.5 w-full overflow-hidden rounded-full bg-[var(--kg-surface-2)]">
              <div className="h-full rounded-full bg-[var(--kg-chart)]" style={{ width: `${progress ?? 0}%` }} />
            </div>
            {goalCtx &&
              (goalCtx.reached ? (
                <p className="mt-2 text-base font-semibold text-[var(--kg-text)]">
                  Meta do mês batida
                  {goalCtx.exceededCents > 0
                    ? `, com ${formatBRL(goalCtx.exceededCents)} acima da meta`
                    : ""}
                  .
                </p>
              ) : (
                <p className="mt-2 text-base leading-relaxed text-[var(--kg-text)]">
                  Faltam <strong className="text-[var(--kg-text)]">{formatBRL(goalCtx.remainingCents)}</strong>{" "}
                  em {goalCtx.daysRemaining} dia(s) restante(s) do mês, contando hoje:{" "}
                  <strong className="text-[var(--kg-text)]">{formatBRL(goalCtx.perDayCents)} por dia</strong>{" "}
                  para bater a meta.
                </p>
              ))}
          </>
        ) : (
          <p className="mt-1 text-base leading-relaxed text-[var(--kg-muted)]">Nenhuma meta definida ainda. Receita do mês até agora: <strong className="text-[var(--kg-text)]">{formatBRL(monthRevenue)}</strong>.</p>
        )}
        {canWrite && (
          <form action={setMonthlyGoalAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="period" value={period} />
            <label className="kg-label min-w-0 flex-1 basis-48 sm:flex-none">
              Meta do mês (R$)
              <Input name="monthly_goal" inputMode="decimal" placeholder="Ex.: 20000,00" className="w-full sm:w-48"
                defaultValue={goal ? (goal / 100).toFixed(2).replace(".", ",") : ""} />
            </label>
            <Button type="submit" variant="secondary" className="w-full sm:w-auto">Salvar meta</Button>
            <span className="text-sm text-[var(--kg-muted)]">Deixe vazio e salve para remover.</span>
          </form>
        )}
      </Card>

      <Card>
        <h2 className="kg-section-title">Fechamento de caixa — por forma de pagamento</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
          Só pedidos concluídos do período, pela forma registrada no pedido. O total confere com a
          receita de pedidos acima.
          {(() => {
            const discounts = periodOrdersOnly
              .filter((o) => o.status === "completed")
              .reduce((n, o) => n + (o.discount_cents ?? 0), 0);
            return discounts > 0
              ? ` Descontos de cupom no período: ${formatBRL(discounts)} (já abatidos dos totais).`
              : "";
          })()}
        </p>
        <ul className="mt-3 flex flex-col gap-1.5 text-base text-[var(--kg-text)]">
          {s.revenueByPayment.map((p) => (
            <li key={p.method} className="flex flex-wrap justify-between gap-3">
              <span>
                {p.label}{" "}
                <span className="text-[var(--kg-muted)]">
                  ({p.orders} pedido(s) · {String(p.sharePercent).replace(".", ",")}%)
                </span>
              </span>
              <strong className="tabular-nums">{formatBRL(p.totalCents)}</strong>
            </li>
          ))}
          <li className="flex justify-between gap-3 border-t border-[var(--kg-border)] pt-2 font-bold">
            <span>Total do caixa do período</span>
            <span className="tabular-nums">
              {formatBRL(s.revenueByPayment.reduce((n, p) => n + p.totalCents, 0))}
            </span>
          </li>
        </ul>
        {s.dailyPayment.length > 1 && (
          <details className="mt-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-base font-bold text-[var(--kg-text)]">
              Fechamento por dia
            </summary>
            <ul className="mt-1 flex flex-col text-base text-[var(--kg-text)]">
              {s.dailyPayment.map((d) => (
                <li key={d.date} className="flex flex-wrap justify-between gap-3 border-b border-[var(--kg-border)] py-2 last:border-0">
                  <span>{formatDate(d.date)}</span>
                  <span className="text-[var(--kg-muted)]">
                    Pix {formatBRL(d.byMethod.pix)} · Dinheiro {formatBRL(d.byMethod.cash)} · Cartão{" "}
                    {formatBRL(d.byMethod.card)}
                    {d.byMethod.unknown > 0 ? ` · Não informado ${formatBRL(d.byMethod.unknown)}` : ""}
                  </span>
                  <strong className="tabular-nums">{formatBRL(d.totalCents)}</strong>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      <div className="flex flex-col gap-4">
        <Card>
          <h2 className="kg-section-title">Receita de pedidos por {s.dailyRevenue.length > 62 ? "mês" : "dia"}</h2>
          {s.dailyRevenue.every((d) => d.revenueCents === 0) ? (
            <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">Nenhum pedido concluído no período.</p>
          ) : (
            <>
              <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
                Só pedidos concluídos. Barra laranja com contorno é hoje; o valor exato de cada dia está na
                lista abaixo do gráfico.
              </p>
              <div
                className="mt-3 flex items-end gap-1.5 overflow-hidden rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] px-3 pb-2 pt-3"
                role="img"
                aria-label={`Gráfico de barras da receita de pedidos concluídos por dia, de ${formatDate(s.dailyRevenue[0].date)} a ${formatDate(s.dailyRevenue[s.dailyRevenue.length - 1].date)}. Maior dia: ${formatBRL(maxDaily)}.`}
              >
                {chartBars.map((d, dayIndex) => {
                  const showValue = d.showValue;
                  const showDayLabel =
                    chartBars.length <= 14 || dayIndex % 5 === 0 || d.isToday || dayIndex === chartBars.length - 1;
                  return (
                    <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${formatDate(d.date)}: ${formatBRL(d.revenueCents)}`}>
                      <span className={`flex h-6 items-end whitespace-nowrap text-xs font-bold tabular-nums text-[var(--kg-text)] sm:text-sm ${chartBars.length > 4 ? "hidden sm:flex" : ""}`}>
                        {showValue ? formatBRL(d.revenueCents) : ""}
                      </span>
                      <div className="flex h-40 w-full items-end border-b-2 border-[var(--kg-border-strong)] bg-[var(--kg-surface-2)] sm:h-48">
                        <div
                          className={`w-full rounded-t-md ${d.isToday ? "bg-[var(--kg-chart-alt)] ring-2 ring-inset ring-[var(--kg-text)]" : "bg-[var(--kg-chart)]"}`}
                          style={{ height: `${dailyBarHeightPercent(d.revenueCents, maxDaily)}%` }}
                        />
                      </div>
                      <span className={`whitespace-nowrap text-xs tabular-nums ${d.isToday ? "font-extrabold text-[var(--kg-text)]" : "font-semibold text-[var(--kg-muted)]"}`}>
                        {showDayLabel ? d.dayLabel : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
              <details className="mt-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-base font-bold text-[var(--kg-text)]">
                  Valores por dia
                </summary>
                <ul className="mt-1 flex flex-col text-base">
                  {chartBars
                    .filter((d) => d.revenueCents > 0)
                    .map((d) => (
                      <li
                        key={d.date}
                        className="flex items-center justify-between gap-3 border-b border-[var(--kg-border)] py-2 last:border-0"
                      >
                        <span className={d.isToday ? "font-bold text-[var(--kg-text)]" : "text-[var(--kg-text)]"}>
                          {formatDate(d.date)}
                          {d.isToday ? " (hoje)" : ""}
                        </span>
                        <span className="font-semibold tabular-nums text-[var(--kg-text)]">
                          {formatBRL(d.revenueCents)}
                        </span>
                      </li>
                    ))}
                </ul>
              </details>
            </>
          )}
          <div className="mt-5 grid gap-5 border-t border-[var(--kg-border)] pt-4 sm:grid-cols-2">
          <div>
          <h3 className="text-base font-bold text-[var(--kg-text)]">Por tipo de pedido</h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-base text-[var(--kg-text)]">
            {(Object.keys(FULFILLMENT_LABELS) as (keyof typeof FULFILLMENT_LABELS)[]).map((f) => (
              <li key={f} className="flex justify-between gap-3">
                <span>{FULFILLMENT_LABELS[f]}</span>
                <span className="shrink-0 font-semibold tabular-nums">{formatBRL(s.revenueByFulfillment[f])}</span>
              </li>
            ))}
          </ul>
          </div>
          <div>
          <h3 className="text-base font-bold text-[var(--kg-text)]">Pedidos por status</h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-base text-[var(--kg-text)]">
            {(Object.keys(ORDER_STATUS_LABELS) as (keyof typeof ORDER_STATUS_LABELS)[]).map((st) => (
              <li key={st} className="flex justify-between gap-3">
                <span>{ORDER_STATUS_LABELS[st]}</span>
                <span className="font-semibold tabular-nums">{s.ordersByStatus[st]}</span>
              </li>
            ))}
          </ul>
          </div>
          </div>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h2 className="kg-section-title">Produtos mais vendidos (concluídos)</h2>
            {s.topProducts.length === 0 ? (
              <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">Sem vendas concluídas no período.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1 text-base">
                {s.topProducts.map((p, i) => (
                  <li key={p.name} className="flex items-center justify-between gap-3 border-b border-[var(--kg-border)] py-2 last:border-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full kg-active text-xs font-extrabold">{i + 1}</span>
                      <span className="min-w-0 break-words font-medium text-[var(--kg-text)]">{p.name} <span className="text-[var(--kg-muted)]">({p.quantity}x)</span></span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatBRL(p.revenueCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <h2 className="kg-section-title">Despesas por categoria</h2>
            {s.expensesByCategory.length === 0 ? (
              <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">Nenhuma despesa lançada no período.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1.5 text-base text-[var(--kg-text)]">
                {s.expensesByCategory.map((c) => (
                  <li key={c.category} className="flex justify-between gap-3">
                    <span>{CATEGORY_LABELS[c.category] ?? c.category}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatBRL(c.totalCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {canWrite && (
        <Card>
          <h2 className="kg-section-title">Novo lançamento</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--kg-muted)]">
            Despesa: insumos, aluguel, equipe, taxas... Outra receita: venda fora do cardápio, por exemplo.
            A categoria precisa combinar com o tipo. Desmarque “Já foi pago/recebido” para lançar como
            conta prevista (a pagar/receber) com vencimento.
          </p>
          <ResettableForm
            action={createFinanceEntryAction}
            savedToken={searchParams.saved?.startsWith("lançamento-") ? searchParams.saved : undefined}
            className="mt-3 flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="period" value={period} />
            <EntryFields today={today} />
            <Button type="submit" className="w-full sm:w-auto">Lançar</Button>
          </ResettableForm>
        </Card>
      )}

      <Card>
        <h2 className="kg-section-title">Lançamentos recentes</h2>
        {entries.length > 50 && (
          <p className="mt-1 text-sm text-[var(--kg-muted)]">
            Mostrando os 50 mais recentes de {entries.length} no período buscado — a exportação CSV
            traz todos.
          </p>
        )}
        {entries.length === 0 ? (
          <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]">Nenhum lançamento manual ainda. Use o formulário acima para lançar a primeira despesa ou receita.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-3">
            {entries.slice(0, 50).map((e) => (
              <li key={e.id} className="border-b border-[var(--kg-border)] pb-3 text-base last:border-0">
                <div className="flex flex-wrap justify-between gap-3">
                  <span className="min-w-0 break-words leading-relaxed text-[var(--kg-text)]">
                    <strong className={`rounded-full px-3 py-1 tabular-nums ${e.kind === "expense" ? "bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]" : "bg-[var(--kg-primary-soft)] text-[var(--kg-on-primary-soft)]"}`}>
                      {e.kind === "expense" ? "−" : "+"} {formatBRL(e.amount_cents)}
                    </strong>{" "}
                    {e.description}{" "}
                    <span className="text-[var(--kg-muted)]">· {CATEGORY_LABELS[e.category] ?? e.category} · {formatDate(e.entry_date)}</span>{" "}
                    {e.paid_at === null && (
                      <>
                        <span className="rounded-full bg-[var(--kg-surface-2)] px-2 py-0.5 text-xs font-bold text-[var(--kg-text)]">Previsto</span>{" "}
                        <span className="text-[var(--kg-muted)]">vence {formatDate(effectiveDueDate(e))}</span>{" "}
                        {effectiveDueDate(e) < today && (
                          <span className="rounded-full bg-[var(--kg-status-late-bg)] px-2 py-0.5 text-xs font-bold text-[var(--kg-status-late-fg)]">Vencido</span>
                        )}
                      </>
                    )}
                  </span>
                </div>
                {canWrite && (
                  <details className="mt-2">
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[var(--kg-text)]">Editar / excluir</summary>
                    <form action={updateFinanceEntryAction} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="period" value={period} />
                      <EntryFields entry={e} today={today} />
                      <Button type="submit" variant="secondary" className="w-full sm:w-auto">Salvar edição</Button>
                    </form>
                    <form action={deleteFinanceEntryAction} className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="period" value={period} />
                      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--kg-text)]">
                        <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--kg-primary)]" name="confirm_delete" required /> confirmo a exclusão
                      </label>
                      <Button type="submit" variant="secondary" className="w-full text-[var(--kg-status-late-fg)] sm:w-auto">Excluir</Button>
                    </form>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
