// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { canManageCatalog } from "@/lib/auth/roles";
import { formatBRL, formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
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
  save: "Nao foi possivel salvar. Se a migration 0018 ainda nao foi aplicada ao vivo, aplique-a no SQL Editor do Supabase.",
  confirm: "Para excluir um lancamento, marque a confirmacao ao lado do botao.",
  goal: "Meta invalida. Use o formato 10000,00 ou deixe vazio para remover a meta.",
};

function EntryFields({ entry, today }: { entry?: FinanceEntry; today: string }) {
  return (
    <>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Tipo
        <Select name="kind" defaultValue={entry?.kind ?? "expense"} className="w-36">
          <option value="expense">Despesa</option>
          <option value="income">Outra receita</option>
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Data
        <Input name="entry_date" type="date" required defaultValue={entry?.entry_date ?? today} className="w-40" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Descricao
        <Input name="description" required maxLength={160} defaultValue={entry?.description ?? ""} placeholder="Ex.: Compra de insumos" className="w-56" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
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
      <label className="flex flex-col gap-1 text-sm font-medium">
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
 * Orcamento e resultado da operacao com dados reais: receita de
 * pedidos concluidos + lancamentos manuais. Estimativa operacional,
 * nao contabilidade.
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
  else warnings.push("Nao foi possivel carregar os pedidos para o financeiro agora.");
  if (entriesRes.status === "fulfilled") entries = entriesRes.value;
  else warnings.push("Lancamentos indisponiveis: aplique a migration 0018 no SQL Editor do Supabase para liberar despesas e meta.");
  if (goalRes.status === "fulfilled") goal = goalRes.value;

  const s = summarizeFinance(orders, entries, period, now);
  const monthRevenue = monthRevenueCents(orders, entries, now);
  const progress = goalProgressPercent(monthRevenue, goal);
  const maxDaily = Math.max(1, ...s.dailyRevenue.map((d) => d.revenueCents));
  const errorMessage = searchParams.error
    ? ERROR_MESSAGES[searchParams.error] ?? decodeURIComponent(searchParams.error)
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Financeiro</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Receita dos pedidos concluidos, despesas lancadas a mao e resultado do periodo.
          E uma estimativa a partir dos pedidos registrados e dos lancamentos manuais — nao e contabilidade.
        </p>
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Periodo">
        {FINANCE_PERIODS.map((p) => (
          <Link
            key={p.value}
            href={`/manager/finance?period=${p.value}`}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium ${period === p.value ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"}`}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      {searchParams.saved && !errorMessage && (
        <Card className="border-green-300 bg-green-50"><p className="text-sm text-green-900">Salvo.</p></Card>
      )}
      {errorMessage && (
        <Card className="border-red-300 bg-red-50"><p className="text-sm text-red-900">{errorMessage}</p></Card>
      )}
      {warnings.map((w) => (
        <Card key={w} className="border-amber-300 bg-amber-50"><p className="text-sm text-amber-900">{w}</p></Card>
      ))}
      {!canWrite && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">Seu cargo ({manager.role}) e somente leitura no Financeiro.</p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <p className="text-xs text-neutral-500">Receita de pedidos concluidos</p>
          <p className="mt-1 text-2xl font-bold">{formatBRL(s.orderRevenueCents)}</p>
          <p className="text-xs text-neutral-500">{s.completedOrders} pedido(s) · ticket medio {formatBRL(s.ticketMedioCents)}</p>
        </Card>
        <Card>
          <p className="text-xs text-neutral-500">Outras receitas</p>
          <p className="mt-1 text-2xl font-bold">{formatBRL(s.otherIncomeCents)}</p>
        </Card>
        <Card>
          <p className="text-xs text-neutral-500">Despesas lancadas</p>
          <p className="mt-1 text-2xl font-bold">{formatBRL(s.expensesCents)}</p>
        </Card>
        <Card className={s.resultCents >= 0 ? "border-green-300" : "border-red-300"}>
          <p className="text-xs text-neutral-500">Resultado do periodo</p>
          <p className={`mt-1 text-2xl font-bold ${s.resultCents >= 0 ? "text-green-700" : "text-red-700"}`}>
            {formatBRL(s.resultCents)}
          </p>
          <p className="text-xs text-neutral-500">
            {s.marginPercent === null ? "sem receita no periodo" : `margem de ${String(s.marginPercent).replace(".", ",")}% sobre a receita`}
          </p>
        </Card>
      </div>

      <Card>
        <h2 className="font-semibold">Meta mensal de receita</h2>
        {goal ? (
          <>
            <p className="mt-1 text-sm text-neutral-600">
              {formatBRL(monthRevenue)} de {formatBRL(goal)} neste mes ({String(progress ?? 0).replace(".", ",")}%)
            </p>
            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-neutral-200">
              <div className="h-full rounded-full bg-green-600" style={{ width: `${progress ?? 0}%` }} />
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-neutral-600">Nenhuma meta definida ainda. Receita do mes ate agora: {formatBRL(monthRevenue)}.</p>
        )}
        {canWrite && (
          <form action={setMonthlyGoalAction} className="mt-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="period" value={period} />
            <label className="flex flex-col gap-1 text-sm font-medium">
              Meta do mes (R$)
              <Input name="monthly_goal" inputMode="decimal" placeholder="Ex.: 20000,00" className="w-40"
                defaultValue={goal ? (goal / 100).toFixed(2).replace(".", ",") : ""} />
            </label>
            <Button type="submit" variant="secondary">Salvar meta</Button>
            <span className="text-xs text-neutral-500">Deixe vazio e salve para remover.</span>
          </form>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Receita de pedidos por dia</h2>
          {s.dailyRevenue.every((d) => d.revenueCents === 0) ? (
            <p className="mt-2 text-sm text-neutral-600">Nenhum pedido concluido no periodo.</p>
          ) : (
            <div className="mt-3 flex items-end gap-1">
              {s.dailyRevenue.map((d) => {
                const showValue =
                  d.revenueCents > 0 &&
                  (s.dailyRevenue.length <= 14 || d.revenueCents === maxDaily);
                return (
                  <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${formatDate(d.date)}: ${formatBRL(d.revenueCents)}`}>
                    <span className="h-4 text-[10px] font-medium whitespace-nowrap text-neutral-700">
                      {showValue ? formatBRL(d.revenueCents) : ""}
                    </span>
                    <div className="flex h-24 w-full items-end rounded-t bg-neutral-100">
                      <div
                        className="w-full rounded-t bg-green-600"
                        style={{ height: `${dailyBarHeightPercent(d.revenueCents, maxDaily)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-neutral-500">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
                  </div>
                );
              })}
            </div>
          )}
          <h3 className="mt-4 font-semibold">Por tipo de pedido</h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {(Object.keys(FULFILLMENT_LABELS) as (keyof typeof FULFILLMENT_LABELS)[]).map((f) => (
              <li key={f} className="flex justify-between gap-3">
                <span>{FULFILLMENT_LABELS[f]}</span>
                <span className="font-medium">{formatBRL(s.revenueByFulfillment[f])}</span>
              </li>
            ))}
          </ul>
          <h3 className="mt-4 font-semibold">Pedidos por status</h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {(Object.keys(ORDER_STATUS_LABELS) as (keyof typeof ORDER_STATUS_LABELS)[]).map((st) => (
              <li key={st} className="flex justify-between gap-3">
                <span>{ORDER_STATUS_LABELS[st]}</span>
                <span className="font-medium">{s.ordersByStatus[st]}</span>
              </li>
            ))}
          </ul>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="font-semibold">Produtos mais vendidos (concluidos)</h2>
            {s.topProducts.length === 0 ? (
              <p className="mt-2 text-sm text-neutral-600">Sem vendas concluidas no periodo.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {s.topProducts.map((p) => (
                  <li key={p.name} className="flex justify-between gap-3">
                    <span>{p.name} <span className="text-neutral-500">({p.quantity}x)</span></span>
                    <span className="font-medium">{formatBRL(p.revenueCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <h2 className="font-semibold">Despesas por categoria</h2>
            {s.expensesByCategory.length === 0 ? (
              <p className="mt-2 text-sm text-neutral-600">Nenhuma despesa lancada no periodo.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {s.expensesByCategory.map((c) => (
                  <li key={c.category} className="flex justify-between gap-3">
                    <span>{CATEGORY_LABELS[c.category] ?? c.category}</span>
                    <span className="font-medium">{formatBRL(c.totalCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {canWrite && (
        <Card>
          <h2 className="font-semibold">Novo lancamento</h2>
          <p className="mt-1 text-xs text-neutral-500">
            Despesa: insumos, aluguel, equipe, taxas... Outra receita: venda fora do cardapio, por exemplo.
            A categoria precisa combinar com o tipo.
          </p>
          <ResettableForm
            action={createFinanceEntryAction}
            savedToken={searchParams.saved?.startsWith("lancamento-") ? searchParams.saved : undefined}
            className="mt-3 flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="period" value={period} />
            <EntryFields today={today} />
            <Button type="submit">Lancar</Button>
          </ResettableForm>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold">Lancamentos recentes</h2>
        {entries.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">Nenhum lancamento manual ainda.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-3">
            {entries.slice(0, 50).map((e) => (
              <li key={e.id} className="border-b border-neutral-100 pb-3 text-sm last:border-0">
                <div className="flex flex-wrap justify-between gap-3">
                  <span>
                    <strong className={e.kind === "expense" ? "text-red-700" : "text-green-700"}>
                      {e.kind === "expense" ? "−" : "+"} {formatBRL(e.amount_cents)}
                    </strong>{" "}
                    {e.description}{" "}
                    <span className="text-neutral-500">· {CATEGORY_LABELS[e.category] ?? e.category} · {formatDate(e.entry_date)}</span>
                  </span>
                </div>
                {canWrite && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-neutral-600">Editar / excluir</summary>
                    <form action={updateFinanceEntryAction} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="period" value={period} />
                      <EntryFields entry={e} today={today} />
                      <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">Salvar edicao</Button>
                    </form>
                    <form action={deleteFinanceEntryAction} className="mt-2 flex items-center gap-2">
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="period" value={period} />
                      <label className="flex items-center gap-1 text-xs text-neutral-600">
                        <input type="checkbox" name="confirm_delete" required /> confirmo a exclusao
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
