/**
 * finance - calculo puro do Financeiro do Manager (2026-12-15).
 * Somente dados reais: receita vem de pedidos CONCLUIDOS (completed);
 * despesas/outras receitas vem de lancamentos manuais. Nenhum número
 * inventado. Datas de pedido agrupadas no fuso America/Sao_Paulo.
 */
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";
import { dateKeyInAppTimeZone } from "@/lib/format";

export type FinancePeriod = "today" | "7d" | "30d" | "month" | "year" | "custom";
export const FINANCE_PERIODS: { value: FinancePeriod; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "month", label: "Mês atual" },
  { value: "year", label: "Ano atual" },
  { value: "custom", label: "Personalizado" },
];

/** Intervalo personalizado validado (YYYY-MM-DD, início <= fim). */
export interface CustomRange { start: string; end: string }
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
export function parseCustomRange(start?: string, end?: string): CustomRange | null {
  if (!start || !end || !DATE_KEY_RE.test(start) || !DATE_KEY_RE.test(end)) return null;
  if (start > end) return null;
  // Data real (rejeita 2026-02-31).
  for (const key of [start, end]) {
    const [y, m, d] = key.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  }
  return { start, end };
}

export type EntryKind = "expense" | "income";
export const EXPENSE_CATEGORIES = ["insumos", "aluguel", "equipe", "taxas", "marketing", "outros"] as const;
export const INCOME_CATEGORIES = ["venda_avulsa", "outra_receita"] as const;
export const CATEGORY_LABELS: Record<string, string> = {
  insumos: "Insumos",
  aluguel: "Aluguel",
  equipe: "Equipe",
  taxas: "Taxas",
  marketing: "Marketing",
  outros: "Outros",
  venda_avulsa: "Venda avulsa",
  outra_receita: "Outra receita",
};

export interface FinanceOrder {
  id: string;
  status: OrderStatus;
  fulfillment: Fulfillment;
  total_cents: number;
  /** Cupom (0027): desconto já abatido do total; ausente = pedido antigo. */
  discount_cents?: number;
  coupon_code?: string | null;
  /** Forma registrada: pix/cash/card; null = não informado/outro. */
  payment_method?: string | null;
  short_code?: string | null;
  created_at: string;
  items: {
    product_id?: string | null;
    product_name: string | null;
    quantity: number;
    unit_price_cents: number;
    addons: { price_cents: number }[];
  }[];
}

export interface FinanceEntry {
  id: string;
  kind: EntryKind;
  entry_date: string; // YYYY-MM-DD
  description: string;
  category: string;
  amount_cents: number;
  /** Vencimento (0025). Ausente em registros antigos = entry_date. */
  due_date?: string | null;
  /**
   * Realizado em (0025): null = previsto/aberto; preenchido = pago/recebido.
   * Ausente (undefined) = registro anterior a 0025, tratado como realizado
   * (era assim que os relatorios sempre somaram) — nunca muda total antigo.
   */
  paid_at?: string | null;
}

/** Realizado? Previsto tem paid_at null explicito; legado sem o campo conta como realizado. */
export function isRealized(entry: FinanceEntry): boolean {
  return entry.paid_at !== null;
}

/** Vencimento efetivo: due_date quando existe, senao a data do lancamento. */
export function effectiveDueDate(entry: FinanceEntry): string {
  return entry.due_date ?? entry.entry_date;
}

/** Data (YYYY-MM-DD) de um instante no fuso do app (America/Sao_Paulo). */
export function spDateKey(instant: Date): string {
  return dateKeyInAppTimeZone(instant);
}

function addDaysKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Intervalo de datas (inclusive) do periodo, ancorado em `now`. */
export function periodRange(
  period: FinancePeriod,
  now: Date,
  custom?: CustomRange | null,
): { start: string; end: string } {
  const today = spDateKey(now);
  if (period === "today") return { start: today, end: today };
  if (period === "7d") return { start: addDaysKey(today, -6), end: today };
  if (period === "30d") return { start: addDaysKey(today, -29), end: today };
  if (period === "year") return { start: `${today.slice(0, 5)}01-01`, end: today };
  if (period === "custom" && custom) return { start: custom.start, end: custom.end };
  return { start: `${today.slice(0, 8)}01`, end: today };
}

/**
 * Estado da margem (Sprint 3, Financeiro honesto):
 * - "no-revenue": sem receita no periodo, margem não existe.
 * - "no-expenses": tem receita mas NENHUMA despesa lancada — mostrar
 *   100% seria enganoso (o custo real só não foi lancado), então a
 *   margem fica null e a tela avisa "sem despesas lancadas".
 * - "ok": receita e despesa lancadas, margem calculada de verdade.
 */
export type MarginState = "no-revenue" | "no-expenses" | "ok";

export type PaymentBucket = "pix" | "cash" | "card" | "unknown";
export const PAYMENT_BUCKET_LABELS: Record<PaymentBucket, string> = {
  pix: "Pix",
  cash: "Dinheiro",
  card: "Cartão",
  unknown: "Não informado / outro",
};
export function paymentBucket(method: string | null | undefined): PaymentBucket {
  return method === "pix" || method === "cash" || method === "card" ? method : "unknown";
}
export interface PaymentBreakdown {
  method: PaymentBucket;
  label: string;
  orders: number;
  totalCents: number;
  sharePercent: number;
}
export interface DailyPayment {
  date: string;
  totalCents: number;
  byMethod: Record<PaymentBucket, number>;
}

export interface FinanceSummary {
  orderRevenueCents: number;
  completedOrders: number;
  ticketMedioCents: number;
  ordersByStatus: Record<OrderStatus, number>;
  revenueByFulfillment: Record<Fulfillment, number>;
  /** Fechamento de caixa: receita de concluídos por forma de pagamento. */
  revenueByPayment: PaymentBreakdown[];
  /** Mesmo fechamento por dia (só dias com receita), p/ conferir o caixa. */
  dailyPayment: DailyPayment[];
  topProducts: { name: string; quantity: number; revenueCents: number }[];
  dailyRevenue: { date: string; revenueCents: number }[];
  otherIncomeCents: number;
  expensesCents: number;
  /** Quantas despesas foram lancadas no periodo (0 = margem não calculada). */
  expenseEntriesCount: number;
  expensesByCategory: { category: string; totalCents: number }[];
  totalRevenueCents: number;
  resultCents: number;
  /** Null sem receita ou sem despesa lancada (nunca 100% enganoso). */
  marginPercent: number | null;
  marginState: MarginState;
}

export function summarizeFinance(
  orders: FinanceOrder[],
  entries: FinanceEntry[],
  period: FinancePeriod,
  now: Date,
  custom?: CustomRange | null,
): FinanceSummary {
  const { start, end } = periodRange(period, now, custom);
  const inRange = (key: string) => key >= start && key <= end;
  const periodOrders = orders.filter((o) => inRange(spDateKey(new Date(o.created_at))));
  const completed = periodOrders.filter((o) => o.status === "completed");
  // Realizado (0025): so lancamentos pagos/recebidos entram nos cards e
  // no resultado. Previsto (paid_at null) nunca soma aqui; legado sem o
  // campo conta como realizado (backfill da 0025 faz o mesmo no banco),
  // entao nenhum total historico muda.
  const periodEntries = entries.filter((e) => inRange(e.entry_date) && isRealized(e));

  const orderRevenueCents = completed.reduce((n, o) => n + o.total_cents, 0);
  const ordersByStatus: Record<OrderStatus, number> = {
    received: 0, accepted: 0, preparing: 0, ready: 0, completed: 0, cancelled: 0,
  };
  for (const o of periodOrders) ordersByStatus[o.status] += 1;

  const revenueByFulfillment: Record<Fulfillment, number> = { table: 0, delivery: 0, pickup: 0 };
  for (const o of completed) revenueByFulfillment[o.fulfillment] += o.total_cents;

  const productMap = new Map<string, { name: string; quantity: number; revenueCents: number }>();
  for (const o of completed) {
    for (const item of o.items) {
      const name = item.product_name ?? "Item sem nome";
      const line = (item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity;
      const cur = productMap.get(name) ?? { name, quantity: 0, revenueCents: 0 };
      cur.quantity += item.quantity;
      cur.revenueCents += line;
      productMap.set(name, cur);
    }
  }
  const paymentMap = new Map<PaymentBucket, { orders: number; totalCents: number }>();
  const dailyPaymentMap = new Map<string, DailyPayment>();
  for (const o of completed) {
    const bucket = paymentBucket(o.payment_method);
    const cur = paymentMap.get(bucket) ?? { orders: 0, totalCents: 0 };
    cur.orders += 1;
    cur.totalCents += o.total_cents;
    paymentMap.set(bucket, cur);
    const dayKey = spDateKey(new Date(o.created_at));
    const day = dailyPaymentMap.get(dayKey) ?? {
      date: dayKey, totalCents: 0, byMethod: { pix: 0, cash: 0, card: 0, unknown: 0 },
    };
    day.totalCents += o.total_cents;
    day.byMethod[bucket] += o.total_cents;
    dailyPaymentMap.set(dayKey, day);
  }
  const revenueByPayment: PaymentBreakdown[] = (
    Object.keys(PAYMENT_BUCKET_LABELS) as PaymentBucket[]
  ).map((bucket) => {
    const v = paymentMap.get(bucket) ?? { orders: 0, totalCents: 0 };
    return {
      method: bucket,
      label: PAYMENT_BUCKET_LABELS[bucket],
      orders: v.orders,
      totalCents: v.totalCents,
      sharePercent: orderRevenueCents > 0 ? Math.round((v.totalCents / orderRevenueCents) * 1000) / 10 : 0,
    };
  });
  const dailyPayment = [...dailyPaymentMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  const topProducts = [...productMap.values()]
    .sort((a, b) => b.revenueCents - a.revenueCents || b.quantity - a.quantity)
    .slice(0, 10);

  const dailyRevenue: { date: string; revenueCents: number }[] = [];
  for (let key = start; key <= end; key = addDaysKey(key, 1)) {
    dailyRevenue.push({ date: key, revenueCents: 0 });
  }
  const dailyIndex = new Map(dailyRevenue.map((d, i) => [d.date, i]));
  for (const o of completed) {
    const i = dailyIndex.get(spDateKey(new Date(o.created_at)));
    if (i !== undefined) dailyRevenue[i].revenueCents += o.total_cents;
  }

  const otherIncomeCents = periodEntries
    .filter((e) => e.kind === "income")
    .reduce((n, e) => n + e.amount_cents, 0);
  const expenseEntries = periodEntries.filter((e) => e.kind === "expense");
  const expensesCents = expenseEntries.reduce((n, e) => n + e.amount_cents, 0);
  const catMap = new Map<string, number>();
  for (const e of expenseEntries) catMap.set(e.category, (catMap.get(e.category) ?? 0) + e.amount_cents);
  const expensesByCategory = [...catMap.entries()]
    .map(([category, totalCents]) => ({ category, totalCents }))
    .sort((a, b) => b.totalCents - a.totalCents);

  const totalRevenueCents = orderRevenueCents + otherIncomeCents;
  const resultCents = totalRevenueCents - expensesCents;
  return {
    orderRevenueCents,
    completedOrders: completed.length,
    ticketMedioCents: completed.length > 0 ? Math.round(orderRevenueCents / completed.length) : 0,
    ordersByStatus,
    revenueByFulfillment,
    revenueByPayment,
    dailyPayment,
    topProducts,
    dailyRevenue,
    otherIncomeCents,
    expensesCents,
    expenseEntriesCount: expenseEntries.length,
    expensesByCategory,
    totalRevenueCents,
    resultCents,
    marginPercent:
      totalRevenueCents > 0 && expenseEntries.length > 0
        ? Math.round((resultCents / totalRevenueCents) * 1000) / 10
        : null,
    marginState:
      totalRevenueCents <= 0 ? "no-revenue" : expenseEntries.length === 0 ? "no-expenses" : "ok",
  };
}

/** Receita total do mes atual (pedidos concluidos + outras receitas). */
export function monthRevenueCents(orders: FinanceOrder[], entries: FinanceEntry[], now: Date): number {
  const s = summarizeFinance(orders, entries, "month", now);
  return s.totalRevenueCents;
}

export function goalProgressPercent(revenueCents: number, goalCents: number | null): number | null {
  if (!goalCents || goalCents <= 0) return null;
  return Math.min(100, Math.round((revenueCents / goalCents) * 1000) / 10);
}

/**
 * Altura da barra do grafico diario (% da area do grafico).
 * Dia sem receita = 0 (sem barra). Dia com receita tem mínimo visual
 * de 10% para não sumir ao lado de um dia forte; acima disso e
 * proporcional ao maior dia. O valor exato vai no rotulo/title.
 */
export function dailyBarHeightPercent(revenueCents: number, maxRevenueCents: number): number {
  if (revenueCents <= 0 || maxRevenueCents <= 0) return 0;
  return Math.max(10, Math.round((revenueCents / maxRevenueCents) * 100));
}

function dayMonthLabel(key: string): string {
  return `${key.slice(8, 10)}/${key.slice(5, 7)}`;
}

/**
 * Rotulo claro do periodo exibido, com as datas reais no fuso do app.
 * Ex.: "Hoje, 16/12/2026" / "De 10/12 a 16/12/2026 (últimos 7 dias,
 * contando hoje)" / "De 01/12 a 16/12/2026 (mês atual, até hoje)".
 */
export function periodRangeLabel(period: FinancePeriod, now: Date, custom?: CustomRange | null): string {
  const { start, end } = periodRange(period, now, custom);
  const year = end.slice(0, 4);
  if (period === "today") return `Hoje, ${dayMonthLabel(end)}/${year}`;
  if (period === "month") {
    return `De ${dayMonthLabel(start)} a ${dayMonthLabel(end)}/${year} (mês atual, até hoje)`;
  }
  if (period === "year") {
    return `De ${dayMonthLabel(start)} a ${dayMonthLabel(end)}/${year} (ano atual, até hoje)`;
  }
  if (period === "custom") {
    return `De ${dayMonthLabel(start)}/${start.slice(0, 4)} a ${dayMonthLabel(end)}/${year} (personalizado)`;
  }
  const days = period === "7d" ? 7 : 30;
  return `De ${dayMonthLabel(start)} a ${dayMonthLabel(end)}/${year} (últimos ${days} dias, contando hoje)`;
}

export interface GoalContext {
  /** Quanto falta para a meta (0 quando já bateu). */
  remainingCents: number;
  /** Quanto passou da meta (0 quando ainda não bateu). */
  exceededCents: number;
  reached: boolean;
  /** Dias restantes do mes contando hoje (hoje ainda da para vender). */
  daysRemaining: number;
  /** Receita por dia restante para bater a meta (teto, em centavos). */
  perDayCents: number;
}

/**
 * Contexto da meta mensal: quanto falta e quanto precisa entrar por
 * dia restante do mes (contando hoje, no fuso do app). Null sem meta.
 */
export function goalContext(
  revenueCents: number,
  goalCents: number | null,
  now: Date,
): GoalContext | null {
  if (!goalCents || goalCents <= 0) return null;
  const today = spDateKey(now);
  const [year, month, day] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const daysRemaining = Math.max(1, daysInMonth - day + 1);
  const remainingCents = Math.max(0, goalCents - revenueCents);
  return {
    remainingCents,
    exceededCents: Math.max(0, revenueCents - goalCents),
    reached: revenueCents >= goalCents,
    daysRemaining,
    perDayCents: remainingCents > 0 ? Math.ceil(remainingCents / daysRemaining) : 0,
  };
}

export interface DailyChartBar {
  date: string;
  /** Dia rotulado "16/12". */
  dayLabel: string;
  revenueCents: number;
  isToday: boolean;
  isMax: boolean;
  /**
   * Valor legível sobre a barra: sempre em periodos curtos (até 14
   * dias); em periodos longos, só no maior dia (o resto fica no
   * titulo da barra e na lista de valores abaixo do grafico).
   */
  showValue: boolean;
}

/** Barras do grafico diario com rotulo de dia/valor e destaque de hoje. */
export function dailyChartBars(
  dailyRevenue: { date: string; revenueCents: number }[],
  todayKey: string,
): DailyChartBar[] {
  const maxRevenueCents = Math.max(0, ...dailyRevenue.map((d) => d.revenueCents));
  return dailyRevenue.map((d) => {
    const isMax = d.revenueCents > 0 && d.revenueCents === maxRevenueCents;
    return {
      date: d.date,
      dayLabel: dayMonthLabel(d.date),
      revenueCents: d.revenueCents,
      isToday: d.date === todayKey,
      isMax,
      showValue: d.revenueCents > 0 && (dailyRevenue.length <= 14 || isMax),
    };
  });
}

/**
 * Fluxo de caixa projetado (0025, 2026-12-17) — contas a pagar/receber.
 *
 * DEFINICAO (a mesma frase vai para a tela): saldo projetado =
 * saldo realizado atual + previstos (paid_at null) com vencimento ate
 * cada data. Saldo realizado atual e quem chama calcula dos dados
 * reais de TODO o historico (pedidos concluidos + lancamentos pagos);
 * esta funcao so projeta. Previsto nunca entra no realizado.
 *
 * Janela: vencidos (due_date < hoje, ainda abertos) + proximos 30 dias
 * (hoje ate hoje+30). Previsto com vencimento alem da janela fica fora
 * dos totais desta secao — a tela declara isso.
 */
export interface CashFlowItem {
  id: string;
  kind: EntryKind;
  description: string;
  category: string;
  amountCents: number;
  /** Com sinal: receita +, despesa -. */
  signedCents: number;
  dueDate: string;
  /** Venceu e ainda nao foi pago/recebido (due_date < hoje). */
  overdue: boolean;
  /** Saldo projetado logo apos este vencimento entrar na conta. */
  projectedBalanceCents: number;
}

export interface CashFlowDay {
  date: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  /** Saldo projetado ao fim deste dia. */
  projectedBalanceCents: number;
}

export interface CashFlowProjection {
  today: string;
  horizon: string;
  /** Previsto a receber na janela (vencidos + proximos 30 dias). */
  forecastIncomeCents: number;
  /** Previsto a pagar na janela (vencidos + proximos 30 dias). */
  forecastExpenseCents: number;
  /** forecastIncome - forecastExpense. */
  forecastNetCents: number;
  /** So a parte vencida e ainda aberta. */
  overdueIncomeCents: number;
  overdueExpenseCents: number;
  /** Saldo realizado atual informado por quem chama (tudo, ate hoje). */
  realizedBalanceCents: number;
  /** realizedBalance + forecastNet (saldo ao fim da janela). */
  projectedEndBalanceCents: number;
  items: CashFlowItem[];
  byDay: CashFlowDay[];
}

export function cashFlowProjection(
  entries: FinanceEntry[],
  now: Date,
  realizedBalanceCents: number,
): CashFlowProjection {
  const today = spDateKey(now);
  const horizon = addDaysKey(today, 30);
  const pending = entries
    .filter((e) => e.paid_at === null && effectiveDueDate(e) <= horizon)
    .map((e) => ({
      entry: e,
      dueDate: effectiveDueDate(e),
      signedCents: e.kind === "income" ? e.amount_cents : -e.amount_cents,
    }))
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        a.entry.entry_date.localeCompare(b.entry.entry_date) ||
        a.entry.id.localeCompare(b.entry.id),
    );

  let balance = realizedBalanceCents;
  let forecastIncomeCents = 0;
  let forecastExpenseCents = 0;
  let overdueIncomeCents = 0;
  let overdueExpenseCents = 0;
  const items: CashFlowItem[] = pending.map(({ entry, dueDate, signedCents }) => {
    balance += signedCents;
    const overdue = dueDate < today;
    if (entry.kind === "income") {
      forecastIncomeCents += entry.amount_cents;
      if (overdue) overdueIncomeCents += entry.amount_cents;
    } else {
      forecastExpenseCents += entry.amount_cents;
      if (overdue) overdueExpenseCents += entry.amount_cents;
    }
    return {
      id: entry.id,
      kind: entry.kind,
      description: entry.description,
      category: entry.category,
      amountCents: entry.amount_cents,
      signedCents,
      dueDate,
      overdue,
      projectedBalanceCents: balance,
    };
  });

  const byDayMap = new Map<string, CashFlowDay>();
  for (const item of items) {
    const day = byDayMap.get(item.dueDate) ?? {
      date: item.dueDate, incomeCents: 0, expenseCents: 0, netCents: 0, projectedBalanceCents: 0,
    };
    if (item.kind === "income") day.incomeCents += item.amountCents;
    else day.expenseCents += item.amountCents;
    day.netCents += item.signedCents;
    day.projectedBalanceCents = item.projectedBalanceCents;
    byDayMap.set(item.dueDate, day);
  }

  return {
    today,
    horizon,
    forecastIncomeCents,
    forecastExpenseCents,
    forecastNetCents: forecastIncomeCents - forecastExpenseCents,
    overdueIncomeCents,
    overdueExpenseCents,
    realizedBalanceCents,
    projectedEndBalanceCents: balance,
    items,
    byDay: [...byDayMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
