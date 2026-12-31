/**
 * Preview real — Dinheiro do dono (piloto aprovado, Sprint 1+).
 * Server component: só dados reais do tenant logado, pelas mesmas
 * leituras do Financeiro oficial. Nenhum número inventado: fonte que
 * falha vira "—" + aviso, nunca zero disfarçado.
 *
 * Definições (as mesmas frases vão para a tela):
 * - Recebido = pedidos concluídos + outras receitas já recebidas
 *   (lançamentos realizados), no período nomeado.
 * - A receber / a pagar = lançamentos previstos ainda abertos
 *   (paid_at null) com vencimento até hoje+30, incluindo vencidos.
 *   Previsto além dessa janela não entra nesses números.
 * - Caixa livre do mês = recebido do mês − despesas já pagas do mês
 *   − contas a pagar da janela acima. Não é saldo bancário.
 * Cada número abre (details/summary) a lista real que o soma.
 * Formulários usam as MESMAS server actions do Financeiro oficial
 * (permissão por papel no servidor).
 */
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatBRL, formatDate } from "@/lib/format";
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  effectiveDueDate,
  goalContext,
  goalProgressPercent,
  isRealized,
  periodRange,
  periodRangeLabel,
  spDateKey,
  summarizeFinance,
  type FinanceEntry,
  type FinanceOrder,
} from "@/modules/finance/calc";
import { summarizeCmv } from "@/modules/finance/margin";
import {
  getMonthlyGoal,
  listFinanceEntries,
  listFinanceOrders,
  listPendingEntries,
  listProductCosts,
} from "@/modules/finance/service";
import {
  createFinanceEntryAction,
  deleteFinanceEntryAction,
  setMonthlyGoalAction,
  updateFinanceEntryAction,
} from "@/app/(manager)/manager/finance/actions";

export interface DinheiroSearchParams {
  tela?: string;
  aba?: string;
  error?: string;
  saved?: string;
}
export interface DinheiroProps {
  client: SupabaseClient;
  tenantId: string;
  searchParams: DinheiroSearchParams;
}

const ABAS = [
  { key: "hoje", label: "Hoje" },
  { key: "caixa", label: "Caixa" },
  { key: "contas", label: "Contas" },
  { key: "custos", label: "Custos" },
] as const;
type Aba = (typeof ABAS)[number]["key"];

const selectStyle = {
  minHeight: 52, border: "1.5px solid var(--pv-line)", borderRadius: 12,
  padding: "0 14px", background: "var(--pv-surface)", color: "var(--pv-ink)", fontSize: 16,
} as const;
const summaryStyle = { cursor: "pointer", listStyle: "none" } as const;

/** Número que abre a lista que o soma. `ok=false` = fonte falhou: "—". */
function Metric({ label, cents, ok, hint, children }: {
  label: string; cents: number; ok: boolean; hint: string; children: React.ReactNode;
}) {
  return (
    <details className="pv-metric">
      <summary style={summaryStyle}>
        <span>{label}</span>
        <b>{ok ? formatBRL(cents) : "—"}</b>
        <small className="pv-sub">{hint} · toque para ver a lista</small>
      </summary>
      <div style={{ marginTop: 8 }}>{children}</div>
    </details>
  );
}

function Line({ left, small, cents, sign }: {
  left: string; small?: string; cents: number; sign?: "+" | "−";
}) {
  return (
    <div className="pv-line">
      <span>{left}{small && <small>{small}</small>}</span>
      <strong>{sign ? `${sign} ` : ""}{formatBRL(cents)}</strong>
    </div>
  );
}

function Empty({ ok, text }: { ok: boolean; text: string }) {
  return <p className="pv-sub">{ok ? text : "Indisponível agora: não foi possível carregar esta fonte. Tente de novo em alguns instantes."}</p>;
}

const amountValue = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** Campos do lançamento — mesmos field names do Financeiro oficial. */
function EntryFields({ entry, today, defaultKind, defaultPaid }: {
  entry?: FinanceEntry; today: string;
  defaultKind?: "expense" | "income"; defaultPaid?: boolean;
}) {
  return (
    <>
      <label>Tipo
        <select name="kind" defaultValue={entry?.kind ?? defaultKind ?? "expense"} style={selectStyle}>
          <option value="expense">Despesa</option>
          <option value="income">Outra receita</option>
        </select>
      </label>
      <label>Data
        <input name="entry_date" type="date" required defaultValue={entry?.entry_date ?? today} />
      </label>
      <label>Vencimento
        <input name="due_date" type="date" defaultValue={entry ? effectiveDueDate(entry) : today} />
      </label>
      <label className="pv-extra">
        <input type="checkbox" name="paid"
          defaultChecked={entry ? entry.paid_at !== null : defaultPaid ?? true} />
        Já foi pago/recebido (desmarcado = previsto, entra em Contas)
      </label>
      <label>Descrição
        <input name="description" required maxLength={160}
          defaultValue={entry?.description ?? ""} placeholder="Ex.: Compra de insumos" />
      </label>
      <label>Categoria
        <select name="category" defaultValue={entry?.category ?? (defaultKind === "income" ? "outra_receita" : "insumos")} style={selectStyle}>
          <optgroup label="Despesas">
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </optgroup>
          <optgroup label="Outras receitas">
            {INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </optgroup>
        </select>
      </label>
      <label>Valor (R$)
        <input name="amount" required inputMode="decimal" placeholder="0,00"
          defaultValue={entry ? amountValue(entry.amount_cents) : ""} />
      </label>
    </>
  );
}

function CreateEntryForm({ today, defaultKind, defaultPaid, title }: {
  today: string; defaultKind: "expense" | "income"; defaultPaid: boolean; title: string;
}) {
  return (
    <details className="pv-card" style={{ marginTop: 12 }}>
      <summary style={summaryStyle}><strong>{title}</strong></summary>
      <form action={createFinanceEntryAction}>
        <input type="hidden" name="period" value="month" />
        <EntryFields today={today} defaultKind={defaultKind} defaultPaid={defaultPaid} />
        <button type="submit" className="pv-cta" style={{ width: "100%", marginTop: 14 }}>Salvar lançamento</button>
      </form>
    </details>
  );
}

/** Lançamento real com editar/excluir (mesmas actions oficiais). */
function EntryCard({ entry, today, extra }: { entry: FinanceEntry; today: string; extra?: string }) {
  const overdue = entry.paid_at === null && effectiveDueDate(entry) < today;
  return (
    <article className={`pv-card${overdue ? " late" : ""}`}>
      <div className="pv-line" style={{ borderBottom: 0, padding: 0 }}>
        <span>
          <strong>{entry.description}</strong>
          <small>
            {entry.paid_at === null
              ? entry.kind === "income" ? "A receber" : "A pagar"
              : entry.kind === "income" ? "Recebido" : "Pago"} · {CATEGORY_LABELS[entry.category] ?? entry.category}
            {" · "}vence {formatDate(effectiveDueDate(entry))}
            {overdue && <span className="pv-wait"> · vencido e ainda aberto</span>}
            {extra ? ` · ${extra}` : ""}
          </small>
        </span>
        <strong>{entry.kind === "income" ? "+ " : "− "}{formatBRL(entry.amount_cents)}</strong>
      </div>
      <details style={{ marginTop: 8 }}>
        <summary style={summaryStyle} className="pv-sub">Editar ou excluir</summary>
        <form action={updateFinanceEntryAction}>
          <input type="hidden" name="id" value={entry.id} />
          <input type="hidden" name="period" value="month" />
          <EntryFields entry={entry} today={today} />
          <button type="submit" className="pv-btn2" style={{ marginTop: 14 }}>Salvar alterações</button>
        </form>
        <form action={deleteFinanceEntryAction} style={{ marginTop: 12 }}>
          <input type="hidden" name="id" value={entry.id} />
          <input type="hidden" name="period" value="month" />
          <label className="pv-extra">
            <input type="checkbox" name="confirm_delete" required /> Confirmo a exclusão deste lançamento
          </label>
          <button type="submit" className="pv-btn2" style={{ marginTop: 8 }}>Excluir lançamento</button>
        </form>
      </details>
    </article>
  );
}

export async function Dinheiro({ client, tenantId, searchParams }: DinheiroProps) {
  const aba: Aba = ABAS.some((a) => a.key === searchParams.aba) ? (searchParams.aba as Aba) : "hoje";
  const now = new Date();
  const today = spDateKey(now);
  const monthRange = periodRange("month", now);
  const horizon30 = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10);

  const [ordersRes, entriesRes, pendingRes, goalRes, costsRes] = await Promise.allSettled([
    listFinanceOrders(client, tenantId, monthRange),
    listFinanceEntries(client, tenantId, monthRange),
    listPendingEntries(client, tenantId, horizon30),
    getMonthlyGoal(client, tenantId),
    listProductCosts(client, tenantId),
  ]);
  const okOrders = ordersRes.status === "fulfilled";
  const okEntries = entriesRes.status === "fulfilled";
  const okPending = pendingRes.status === "fulfilled";
  const okGoal = goalRes.status === "fulfilled";
  const okCosts = costsRes.status === "fulfilled";
  const orders: FinanceOrder[] = okOrders ? ordersRes.value : [];
  const entries: FinanceEntry[] = okEntries ? entriesRes.value : [];
  const pending: FinanceEntry[] = okPending ? pendingRes.value : [];
  const goal = okGoal ? goalRes.value : null;

  const month = summarizeFinance(orders, entries, "month", now);
  const day = summarizeFinance(orders, entries, "today", now);
  const okReceived = okOrders && okEntries;

  const completedIn = (key: string | null) => orders.filter((o) =>
    o.status === "completed" && (key === null || spDateKey(new Date(o.created_at)) === key));
  const realizedIn = (kind: "income" | "expense", key: string | null) => entries.filter((e) =>
    e.kind === kind && isRealized(e) && (key === null || e.entry_date === key));
  const pendingIncome = pending.filter((e) => e.kind === "income");
  const pendingExpense = pending.filter((e) => e.kind === "expense");
  const sum = (list: { amount_cents: number }[]) => list.reduce((n, e) => n + e.amount_cents, 0);
  const aReceber = sum(pendingIncome);
  const aPagar = sum(pendingExpense);
  const caixaLivre = month.totalRevenueCents - month.expensesCents - aPagar;

  const progress = goalProgressPercent(month.totalRevenueCents, goal);
  const goalCtx = goalContext(month.totalRevenueCents, goal, now);
  const cmv = okCosts ? summarizeCmv(orders, costsRes.value) : null;
  const productsTotal = okCosts ? costsRes.value.size : 0;
  const productsNoCost = okCosts ? [...costsRes.value.values()].filter((c) => c === null).length : 0;
  const pct = (v: number) => `${String(v).replace(".", ",")}%`;

  const receivedList = (key: string | null, ok: boolean) => {
    const done = completedIn(key);
    const other = realizedIn("income", key);
    if (!ok) return <Empty ok={false} text="" />;
    if (done.length === 0 && other.length === 0)
      return <Empty ok text="Nenhum pedido concluído nem outra receita recebida neste período." />;
    return (
      <>
        {done.map((o) => (
          <Line key={o.id} left={`Pedido #${o.short_code ?? o.id.slice(0, 6)}`}
            small={`concluído · ${formatDate(spDateKey(new Date(o.created_at)))}`} cents={o.total_cents} sign="+" />
        ))}
        {other.map((e) => (
          <Line key={e.id} left={e.description}
            small={`${CATEGORY_LABELS[e.category] ?? e.category} · recebido · ${formatDate(e.entry_date)}`}
            cents={e.amount_cents} sign="+" />
        ))}
        <Line left="Total recebido" cents={done.reduce((n, o) => n + o.total_cents, 0) + sum(other)} />
      </>
    );
  };

  const pendingList = (list: FinanceEntry[], emptyText: string) => {
    if (!okPending) return <Empty ok={false} text="" />;
    if (list.length === 0) return <Empty ok text={emptyText} />;
    return (
      <>
        {list.map((e) => (
          <Line key={e.id} left={e.description}
            small={`vence ${formatDate(effectiveDueDate(e))}${effectiveDueDate(e) < today ? " · vencido e ainda aberto" : ""}`}
            cents={e.amount_cents} sign={e.kind === "income" ? "+" : "−"} />
        ))}
        <Line left="Total" cents={sum(list)} />
      </>
    );
  };

  return (
    <section style={{ maxWidth: 1100, margin: "0 auto" }}>
      <h2>Dinheiro</h2>
      <p className="pv-sub">
        Recebido, a receber e caixa livre são contas diferentes — cada número abre a lista real que o soma.
        Estimativa operacional com os dados lançados, não contabilidade.
      </p>
      {searchParams.saved && <p className="pv-note" role="status">Feito. Lançamento salvo de verdade.</p>}
      {searchParams.error && (
        <p className="pv-error" role="alert">
          Não deu pra salvar ({searchParams.error}). Confira os campos e seu papel na loja.
        </p>
      )}
      {(!okOrders || !okEntries || !okPending) && (
        <p className="pv-error" role="alert">
          Parte dos dados não carregou agora — os números afetados aparecem como “—”, nunca como zero.
        </p>
      )}

      <nav className="pv-filters" aria-label="Abas do Dinheiro" style={{ margin: "12px 0" }}>
        {ABAS.map((a) => (
          <Link key={a.key} href={`?tela=dinheiro&aba=${a.key}`}
            className={aba === a.key ? "on" : undefined} aria-current={aba === a.key ? "page" : undefined}>
            {a.label}
          </Link>
        ))}
      </nav>

      {aba === "hoje" && (
        <>
          <p className="pv-sub">{periodRangeLabel("today", now)} · mês: {periodRangeLabel("month", now)}</p>
          <div className="pv-metrics">
            <Metric label="Recebido hoje" cents={day.totalRevenueCents} ok={okReceived}
              hint="pedidos concluídos de hoje + outras receitas recebidas hoje">
              {receivedList(today, okReceived)}
            </Metric>
            <Metric label="Recebido no mês" cents={month.totalRevenueCents} ok={okReceived}
              hint="pedidos concluídos do mês + outras receitas recebidas no mês">
              {receivedList(null, okReceived)}
            </Metric>
            <Metric label="A receber" cents={aReceber} ok={okPending}
              hint={`previstos abertos vencendo até ${formatDate(horizon30)}, incluindo vencidos`}>
              {pendingList(pendingIncome, "Nenhuma conta a receber aberta nessa janela.")}
            </Metric>
            <Metric label="Caixa livre do mês" cents={caixaLivre} ok={okReceived && okPending}
              hint="recebido do mês − despesas pagas do mês − contas a pagar da janela; não é saldo bancário">
              {okReceived && okPending ? (
                <>
                  <Line left="Recebido no mês" cents={month.totalRevenueCents} sign="+" />
                  <Line left="Despesas já pagas no mês" cents={month.expensesCents} sign="−" />
                  <Line left={`Contas a pagar até ${formatDate(horizon30)}`} cents={aPagar} sign="−" />
                  <Line left="Caixa livre do mês" cents={caixaLivre} />
                </>
              ) : <Empty ok={false} text="" />}
            </Metric>
          </div>

          <div className="pv-card" style={{ marginTop: 12 }}>
            <strong>Hoje em pedidos</strong>
            {okOrders ? (
              <>
                <Line left="Pedidos concluídos hoje" cents={day.orderRevenueCents} />
                <p className="pv-sub">
                  {day.completedOrders} pedido(s) concluído(s)
                  {day.completedOrders > 0 ? ` · ticket médio ${formatBRL(day.ticketMedioCents)}` : ""}
                </p>
                {day.revenueByPayment.filter((p) => p.orders > 0).map((p) => (
                  <Line key={p.method} left={p.label} small={`${p.orders} pedido(s) · ${pct(p.sharePercent)} do dia`}
                    cents={p.totalCents} />
                ))}
              </>
            ) : <Empty ok={false} text="" />}
          </div>

          <div className="pv-card" style={{ marginTop: 12 }}>
            <strong>Meta do mês</strong>
            {!okGoal ? <Empty ok={false} text="" />
              : goal === null ? <p className="pv-sub">Nenhuma meta mensal definida ainda. Defina abaixo para acompanhar o mês.</p>
              : (
                <>
                  <Line left="Recebido no mês" cents={month.totalRevenueCents} />
                  <Line left="Meta do mês" cents={goal} />
                  <p className="pv-sub">
                    {progress !== null ? `${pct(progress)} da meta. ` : ""}
                    {goalCtx?.reached
                      ? `Meta batida${goalCtx.exceededCents > 0 ? `, ${formatBRL(goalCtx.exceededCents)} acima` : ""}.`
                      : goalCtx
                        ? `Faltam ${formatBRL(goalCtx.remainingCents)} em ${goalCtx.daysRemaining} dia(s) contando hoje — ${formatBRL(goalCtx.perDayCents)} por dia.`
                        : ""}
                  </p>
                </>
              )}
            <form action={setMonthlyGoalAction}>
              <input type="hidden" name="period" value="month" />
              <label>Meta mensal (R$) — vazio remove a meta
                <input name="monthly_goal" inputMode="decimal" placeholder="Ex.: 20000,00"
                  defaultValue={goal !== null ? amountValue(goal) : ""} />
              </label>
              <button type="submit" className="pv-btn2" style={{ marginTop: 12 }}>Salvar meta</button>
            </form>
          </div>
        </>
      )}

      {aba === "caixa" && (
        <>
          <p className="pv-sub">Fechamento do mês ({periodRangeLabel("month", now)}), só pedidos concluídos.</p>
          <div className="pv-metrics">
            <Metric label="Recebido no mês" cents={month.totalRevenueCents} ok={okReceived}
              hint="pedidos concluídos + outras receitas recebidas">
              {receivedList(null, okReceived)}
            </Metric>
            <Metric label="Despesas pagas no mês" cents={month.expensesCents} ok={okEntries}
              hint="lançamentos de despesa já pagos no mês">
              {!okEntries ? <Empty ok={false} text="" />
                : realizedIn("expense", null).length === 0
                  ? <Empty ok text="Nenhuma despesa paga lançada no mês." />
                  : (
                    <>
                      {realizedIn("expense", null).map((e) => (
                        <Line key={e.id} left={e.description}
                          small={`${CATEGORY_LABELS[e.category] ?? e.category} · ${formatDate(e.entry_date)}`}
                          cents={e.amount_cents} sign="−" />
                      ))}
                      <Line left="Total de despesas pagas" cents={month.expensesCents} />
                    </>
                  )}
            </Metric>
            <Metric label="Resultado do mês" cents={month.resultCents} ok={okReceived}
              hint="recebido do mês − despesas pagas do mês">
              {okReceived ? (
                <>
                  <Line left="Recebido no mês" cents={month.totalRevenueCents} sign="+" />
                  <Line left="Despesas pagas no mês" cents={month.expensesCents} sign="−" />
                  <Line left="Resultado do mês" cents={month.resultCents} />
                </>
              ) : <Empty ok={false} text="" />}
            </Metric>
          </div>
          <p className="pv-note">
            {month.marginState === "ok" && month.marginPercent !== null
              ? `Margem de ${pct(month.marginPercent)} sobre o recebido do mês, com as despesas lançadas até agora.`
              : month.marginState === "no-expenses"
                ? "Sem despesas lançadas no mês: a margem não é calculada (mostrar 100% seria enganoso)."
                : "Sem recebido no mês ainda: margem não existe por enquanto."}
          </p>

          <div className="pv-card" style={{ marginTop: 12 }}>
            <strong>Por forma de pagamento (mês)</strong>
            {okOrders ? month.revenueByPayment.map((p) => (
              <Line key={p.method} left={p.label}
                small={`${p.orders} pedido(s) concluído(s) · ${pct(p.sharePercent)}`} cents={p.totalCents} />
            )) : <Empty ok={false} text="" />}
          </div>

          <div className="pv-card" style={{ marginTop: 12 }}>
            <strong>Por dia (mês, pedidos concluídos)</strong>
            {okOrders ? month.dailyPayment.length === 0
              ? <Empty ok text="Nenhum dia com pedido concluído no mês." />
              : month.dailyPayment.map((d) => (
                  <Line key={d.date} left={formatDate(d.date)}
                    small={`Pix ${formatBRL(d.byMethod.pix)} · Dinheiro ${formatBRL(d.byMethod.cash)} · Cartão ${formatBRL(d.byMethod.card)} · Não informado ${formatBRL(d.byMethod.unknown)}`}
                    cents={d.totalCents} />
                ))
              : <Empty ok={false} text="" />}
          </div>

          <p style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            <a className="pv-btn2" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
              href="/manager/finance/export?kind=orders&period=month">Exportar pedidos do mês (CSV)</a>
            <a className="pv-btn2" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
              href="/manager/finance/export?kind=entries&period=month">Exportar lançamentos do mês (CSV)</a>
          </p>
        </>
      )}

      {aba === "contas" && (
        <>
          <p className="pv-sub">
            Previsto não é recebido nem pago: são contas abertas com vencimento até {formatDate(horizon30)},
            incluindo as vencidas. Previsto além dessa data não entra aqui.
          </p>
          <div className="pv-metrics">
            <Metric label="A receber" cents={aReceber} ok={okPending} hint="contas previstas a receber na janela">
              {pendingList(pendingIncome, "Nenhuma conta a receber aberta nessa janela.")}
            </Metric>
            <Metric label="A pagar" cents={aPagar} ok={okPending} hint="contas previstas a pagar na janela">
              {pendingList(pendingExpense, "Nenhuma conta a pagar aberta nessa janela.")}
            </Metric>
          </div>

          <h3 style={{ margin: "18px 0 8px" }}>A receber ({pendingIncome.length})</h3>
          <div className="pv-queue">
            {!okPending ? <Empty ok={false} text="" />
              : pendingIncome.length === 0
                ? <p className="pv-note">Nada a receber em aberto nessa janela.</p>
                : pendingIncome.map((e) => <EntryCard key={e.id} entry={e} today={today} />)}
          </div>
          <h3 style={{ margin: "18px 0 8px" }}>A pagar ({pendingExpense.length})</h3>
          <div className="pv-queue">
            {!okPending ? <Empty ok={false} text="" />
              : pendingExpense.length === 0
                ? <p className="pv-note">Nada a pagar em aberto nessa janela.</p>
                : pendingExpense.map((e) => <EntryCard key={e.id} entry={e} today={today} />)}
          </div>
          <p className="pv-sub" style={{ marginTop: 12 }}>
            Para dar baixa, edite a conta e marque “Já foi pago/recebido” — ela sai de Contas e entra no recebido/despesas.
          </p>
          <CreateEntryForm today={today} defaultKind="expense" defaultPaid={false}
            title="Nova conta prevista (a pagar ou a receber)" />
        </>
      )}

      {aba === "custos" && (
        <>
          <p className="pv-sub">Custos do mês ({periodRangeLabel("month", now)}), só com o que foi lançado/cadastrado.</p>
          <div className="pv-metrics">
            <Metric label="Despesas pagas no mês" cents={month.expensesCents} ok={okEntries}
              hint="lançamentos de despesa já pagos no mês">
              {!okEntries ? <Empty ok={false} text="" />
                : realizedIn("expense", null).length === 0
                  ? <Empty ok text="Nenhuma despesa paga lançada no mês." />
                  : (
                    <>
                      {realizedIn("expense", null).map((e) => (
                        <Line key={e.id} left={e.description}
                          small={`${CATEGORY_LABELS[e.category] ?? e.category} · ${formatDate(e.entry_date)}`}
                          cents={e.amount_cents} sign="−" />
                      ))}
                      <Line left="Total de despesas pagas" cents={month.expensesCents} />
                    </>
                  )}
            </Metric>
            <Metric label="Custo dos itens vendidos (mês)" cents={cmv?.knownCostCents ?? 0}
              ok={okCosts && okOrders}
              hint="custo atual cadastrado × itens de pedidos concluídos do mês">
              {cmv && okOrders ? (
                <>
                  <Line left="Custo conhecido dos itens vendidos" cents={cmv.knownCostCents} />
                  <Line left="Receita dos itens com custo cadastrado" cents={cmv.coveredRevenueCents} />
                  <Line left="Receita de todos os itens vendidos" cents={cmv.itemsRevenueCents} />
                  <p className="pv-sub">
                    {cmv.coveragePercent === null
                      ? "Nenhum item vendido no mês ainda."
                      : `Cobertura: ${pct(cmv.coveragePercent)} da receita de itens tem custo cadastrado` +
                        (cmv.cmvPercent !== null ? ` · CMV de ${pct(cmv.cmvPercent)} sobre a parte coberta.` : ".")}
                  </p>
                </>
              ) : <Empty ok={false} text="" />}
            </Metric>
          </div>

          <div className="pv-card" style={{ marginTop: 12 }}>
            <strong>Despesas pagas por categoria (mês)</strong>
            {!okEntries ? <Empty ok={false} text="" />
              : month.expensesByCategory.length === 0
                ? <Empty ok text="Nenhuma despesa paga lançada no mês." />
                : month.expensesByCategory.map((c) => (
                    <Line key={c.category} left={CATEGORY_LABELS[c.category] ?? c.category} cents={c.totalCents} />
                  ))}
          </div>

          <p className="pv-note">
            {okCosts
              ? productsTotal === 0
                ? "Nenhum produto cadastrado ainda — sem custo por prato, o CMV não existe."
                : `${productsNoCost} de ${productsTotal} produto(s) sem custo cadastrado. Item sem custo não entra no CMV (nada é estimado). Cadastre o custo no catálogo oficial.`
              : "Custos por produto indisponíveis agora."}
          </p>

          <h3 style={{ margin: "18px 0 8px" }}>Despesas do mês lançadas</h3>
          <div className="pv-queue">
            {!okEntries ? <Empty ok={false} text="" />
              : entries.filter((e) => e.kind === "expense").length === 0
                ? <p className="pv-note">Nenhuma despesa lançada no mês.</p>
                : entries.filter((e) => e.kind === "expense").map((e) => (
                    <EntryCard key={e.id} entry={e} today={today}
                      extra={isRealized(e) ? "já paga" : "prevista"} />
                  ))}
          </div>
          <CreateEntryForm today={today} defaultKind="expense" defaultPaid
            title="Nova despesa ou outra receita" />
        </>
      )}
    </section>
  );
}

export default Dinheiro;
