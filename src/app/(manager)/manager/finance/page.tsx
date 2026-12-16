// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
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
  dailyBarHeightPercent,
  FINANCE_PERIODS,
  INCOME_CATEGORIES,
  goalProgressPercent,
  monthRevenueCents,
  spDateKey,
  summarizeFinance,
  type FinanceEntry,
  type FinanceOrder,
  type FinancePeriod,
} from "@/modules/finance/calc";
import { getMonthlyGoal, listFinanceEntries, listFinanceOrders } from "@/modules/finance/service";
import { FULFILLMENT_LABELS, ORDER_STATUS_LABELS } from "@/modules/orders/types";
import {
  createFinanceEntryAction,
  deleteFinanceEntryAction,
  setMonthlyGoalAction,
  updateFinanceEntryAction,
} from "@/app/(manager)/manager/finance/actions";

const ERROR_MESSAGES: Record<string, string> = {
  save: "Não foi possível salvar. Se a migration 0018 ainda não foi aplicada ao vivo, aplique-a no SQL Editor do Supabase.",
  confirm: "Para excluir um lançamento, marque a confirmação ao lado do botao.",
  goal: "Meta inválida. Use o formato 10000,00 ou deixe vazio para remover a meta.",
};

function EntryFields({ entry, today }: { entry?: FinanceEntry; today: string }) {
  return (
    <>
      <label className="kg-label">
        Tipo
        <Select name="kind" defaultValue={entry?.kind ?? "expense"} className="w-36">
          <option value="expense">Despesa</option>
          <option value="income">Outra receita</option>
        </Select>
      </label>
      <label className="kg-label">
        Data
        <Input name="entry_date" type="date" required defaultValue={entry?.entry_date ?? today} className="w-40" />
      </label>
      <label className="kg-label">
        Descrição
        <Input name="description" required maxLength={160} defaultValue={entry?.description ?? ""} placeholder="Ex.: Compra de insumos" className="w-56" />
      </label>
      <label className="kg-label">
        Categoria
        <Select name="category" defaultValue={entry?.category ?? "insumos"} className="w-44">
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
      <label className="kg-label">
        Valor (R$)
        <Input
          name="amount" required inputMode="decimal" placeholder="0,00" className="w-28"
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
  searchParams: { period?: string; error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const canWrite = canManageCatalog(manager.role);
  const period: FinancePeriod = FINANCE_PERIODS.some((p) => p.value === searchParams.period)
    ? (searchParams.period as FinancePeriod)
    : "month";
  const now = new Date();
  const today = spDateKey(now);

  let orders: FinanceOrder[] = [];
  let entries: FinanceEntry[] = [];
  let goal: number | null = null;
  const warnings: string[] = [];
  const [ordersRes, entriesRes, goalRes] = await Promise.allSettled([
    listFinanceOrders(client, manager.tenantId),
    listFinanceEntries(client, manager.tenantId),
    getMonthlyGoal(client, manager.tenantId),
  ]);
  if (ordersRes.status === "fulfilled") orders = ordersRes.value;
  else warnings.push("Não foi possível carregar os pedidos para o financeiro agora.");
  if (entriesRes.status === "fulfilled") entries = entriesRes.value;
  else warnings.push("Lançamentos indisponíveis: aplique a migration 0018 no SQL Editor do Supabase para liberar despesas e meta.");
  if (goalRes.status === "fulfilled") goal = goalRes.value;

  const s = summarizeFinance(orders, entries, period, now);
  const monthRevenue = monthRevenueCents(orders, entries, now);
  const progress = goalProgressPercent(monthRevenue, goal);
  const maxDaily = Math.max(1, ...s.dailyRevenue.map((d) => d.revenueCents));
  const errorMessage = searchParams.error
    ? ERROR_MESSAGES[searchParams.error] ?? decodeURIComponent(searchParams.error)
    : null;

  return (
    <div className={`${pageIdentityClass("bank")} flex flex-col gap-5 tabular-nums`}>
      <IdentityHeader
        identity="bank"
        title="Financeiro"
        subtitle="Receita dos pedidos concluídos, despesas lançadas à mão e resultado do período. É uma estimativa a partir dos pedidos registrados e dos lançamentos manuais — não é contabilidade."
      >
        <div className={`rounded-2xl px-4 py-3 text-right text-white shadow-soft ${s.resultCents >= 0 ? "bg-teal-700" : "bg-red-700"}`}>
          <p className="text-[11px] font-bold uppercase tracking-wide text-white/75">Resultado do período</p>
          <p className="text-xl font-extrabold tabular-nums">{formatBRL(s.resultCents)}</p>
        </div>
      </IdentityHeader>

      <nav className="flex flex-wrap gap-2" aria-label="Período">
        {FINANCE_PERIODS.map((p) => (
          <Link
            key={p.value}
            href={`/manager/finance?period=${p.value}`}
            className={`kg-chip shadow-soft ${period === p.value ? "border-teal-700 bg-teal-700 text-white" : "border-teal-900/15 bg-white text-ink-700 hover:border-teal-600 hover:text-teal-800"}`}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      {searchParams.saved && !errorMessage && <p className="kg-alert-ok" role="status">Salvo.</p>}
      {errorMessage && <p className="kg-alert-error" role="alert">{errorMessage}</p>}
      {warnings.map((w) => (
        <p key={w} className="kg-alert-warn" role="alert">{w}</p>
      ))}
      {!canWrite && (
        <p className="kg-alert-warn" role="alert">Seu cargo ({manager.role}) é somente leitura no Financeiro.</p>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="border-t-4 border-t-teal-600">
          <p className="text-[11px] font-bold uppercase tracking-wide text-teal-800/70">Receita de pedidos concluídos</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{formatBRL(s.orderRevenueCents)}</p>
          <p className="text-xs text-ink-500">{s.completedOrders} pedido(s) · ticket médio {formatBRL(s.ticketMedioCents)}</p>
        </Card>
        <Card className="border-t-4 border-t-teal-400">
          <p className="text-[11px] font-bold uppercase tracking-wide text-teal-800/70">Outras receitas</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{formatBRL(s.otherIncomeCents)}</p>
        </Card>
        <Card className="border-t-4 border-t-red-400">
          <p className="text-[11px] font-bold uppercase tracking-wide text-red-800/60">Despesas lançadas</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight text-ink-950">{formatBRL(s.expensesCents)}</p>
        </Card>
        <Card className={s.resultCents >= 0 ? "border-teal-700 bg-teal-900 text-white" : "border-red-700 bg-red-900 text-white"}>
          <p className="text-[11px] font-bold uppercase tracking-wide text-white/70">Resultado do período</p>
          <p className="mt-1 text-[28px] font-extrabold tracking-tight tabular-nums">
            {formatBRL(s.resultCents)}
          </p>
          <p className="text-xs text-white/70">
            {s.marginPercent === null ? "sem receita no período" : `margem de ${String(s.marginPercent).replace(".", ",")}% sobre a receita`}
          </p>
        </Card>
      </div>

      <Card>
        <h2 className="kg-section-title">Meta mensal de receita</h2>
        {goal ? (
          <>
            <p className="mt-1 text-sm text-ink-600">
              {formatBRL(monthRevenue)} de {formatBRL(goal)} neste mês ({String(progress ?? 0).replace(".", ",")}%)
            </p>
            <div className="mt-3 h-3.5 w-full overflow-hidden rounded-full bg-teal-900/10">
              <div className="h-full rounded-full bg-gradient-to-r from-teal-700 to-teal-500" style={{ width: `${progress ?? 0}%` }} />
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-ink-600">Nenhuma meta definida ainda. Receita do mês até agora: {formatBRL(monthRevenue)}.</p>
        )}
        {canWrite && (
          <form action={setMonthlyGoalAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="period" value={period} />
            <label className="kg-label">
              Meta do mês (R$)
              <Input name="monthly_goal" inputMode="decimal" placeholder="Ex.: 20000,00" className="w-40"
                defaultValue={goal ? (goal / 100).toFixed(2).replace(".", ",") : ""} />
            </label>
            <Button type="submit" variant="secondary">Salvar meta</Button>
            <span className="text-xs text-ink-500">Deixe vazio e salve para remover.</span>
          </form>
        )}
      </Card>

      <div className="flex flex-col gap-4">
        <Card className="border-teal-900/15">
          <h2 className="kg-section-title">Receita de pedidos por dia</h2>
          {s.dailyRevenue.every((d) => d.revenueCents === 0) ? (
            <p className="kg-empty mt-3">Nenhum pedido concluído no período.</p>
          ) : (
            <div className="mt-4 flex items-end gap-1.5 rounded-2xl bg-teal-50/70 px-3 pb-2 pt-3">
              {s.dailyRevenue.map((d) => {
                const showValue =
                  d.revenueCents > 0 &&
                  (s.dailyRevenue.length <= 14 || d.revenueCents === maxDaily);
                return (
                  <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${formatDate(d.date)}: ${formatBRL(d.revenueCents)}`}>
                    <span className="h-4 text-[10px] font-medium whitespace-nowrap text-ink-700">
                      {showValue ? formatBRL(d.revenueCents) : ""}
                    </span>
                    <div className="flex h-40 w-full items-end rounded-t-lg bg-white/70 sm:h-48">
                      <div
                        className="w-full rounded-t-lg bg-gradient-to-t from-teal-700 to-teal-400"
                        style={{ height: `${dailyBarHeightPercent(d.revenueCents, maxDaily)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-ink-500">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-5 grid gap-5 border-t border-teal-900/10 pt-4 sm:grid-cols-2">
          <div>
          <h3 className="font-semibold">Por tipo de pedido</h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {(Object.keys(FULFILLMENT_LABELS) as (keyof typeof FULFILLMENT_LABELS)[]).map((f) => (
              <li key={f} className="flex justify-between gap-3">
                <span>{FULFILLMENT_LABELS[f]}</span>
                <span className="font-semibold tabular-nums">{formatBRL(s.revenueByFulfillment[f])}</span>
              </li>
            ))}
          </ul>
          </div>
          <div>
          <h3 className="font-semibold">Pedidos por status</h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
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
              <p className="kg-empty mt-3">Sem vendas concluídas no período.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {s.topProducts.map((p, i) => (
                  <li key={p.name} className="flex items-center justify-between gap-3 border-b border-ink-50 py-1.5 last:border-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-[11px] font-extrabold text-white">{i + 1}</span>
                      <span className="truncate">{p.name} <span className="text-ink-500">({p.quantity}x)</span></span>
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
              <p className="kg-empty mt-3">Nenhuma despesa lançada no período.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {s.expensesByCategory.map((c) => (
                  <li key={c.category} className="flex justify-between gap-3">
                    <span>{CATEGORY_LABELS[c.category] ?? c.category}</span>
                    <span className="font-semibold tabular-nums">{formatBRL(c.totalCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {canWrite && (
        <Card className="border-l-4 border-l-teal-600">
          <h2 className="kg-section-title">Novo lançamento</h2>
          <p className="mt-1 text-xs text-ink-500">
            Despesa: insumos, aluguel, equipe, taxas... Outra receita: venda fora do cardápio, por exemplo.
            A categoria precisa combinar com o tipo.
          </p>
          <ResettableForm
            action={createFinanceEntryAction}
            savedToken={searchParams.saved?.startsWith("lançamento-") ? searchParams.saved : undefined}
            className="mt-3 flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="period" value={period} />
            <EntryFields today={today} />
            <Button type="submit">Lancar</Button>
          </ResettableForm>
        </Card>
      )}

      <Card>
        <h2 className="kg-section-title">Lançamentos recentes</h2>
        {entries.length === 0 ? (
          <p className="kg-empty mt-3">Nenhum lançamento manual ainda. Use o formulário acima para lançar a primeira despesa ou receita.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-3">
            {entries.slice(0, 50).map((e) => (
              <li key={e.id} className="border-b border-ink-50 pb-3 text-sm last:border-0">
                <div className="flex flex-wrap justify-between gap-3">
                  <span>
                    <strong className={`rounded-full px-2.5 py-0.5 tabular-nums ${e.kind === "expense" ? "bg-red-50 text-red-700" : "bg-teal-50 text-teal-800"}`}>
                      {e.kind === "expense" ? "−" : "+"} {formatBRL(e.amount_cents)}
                    </strong>{" "}
                    {e.description}{" "}
                    <span className="text-ink-500">· {CATEGORY_LABELS[e.category] ?? e.category} · {formatDate(e.entry_date)}</span>
                  </span>
                </div>
                {canWrite && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-ink-600">Editar / excluir</summary>
                    <form action={updateFinanceEntryAction} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="period" value={period} />
                      <EntryFields entry={e} today={today} />
                      <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">Salvar edição</Button>
                    </form>
                    <form action={deleteFinanceEntryAction} className="mt-2 flex items-center gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="period" value={period} />
                      <label className="flex items-center gap-1 text-xs text-ink-600">
                        <input type="checkbox" name="confirm_delete" required /> confirmo a exclusão
                      </label>
                      <Button type="submit" variant="secondary" className="px-3 py-1 text-xs text-red-700">Excluir</Button>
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
