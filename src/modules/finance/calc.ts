/**
 * finance - calculo puro do Financeiro do Manager (2026-12-15).
 * Somente dados reais: receita vem de pedidos CONCLUIDOS (completed);
 * despesas/outras receitas vem de lancamentos manuais. Nenhum número
 * inventado. Datas de pedido agrupadas no fuso America/Sao_Paulo.
 */
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";
import { dateKeyInAppTimeZone } from "@/lib/format";

export type FinancePeriod = "today" | "7d" | "30d" | "month";
export const FINANCE_PERIODS: { value: FinancePeriod; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "month", label: "Mês atual" },
];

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
  created_at: string;
  items: {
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
export function periodRange(period: FinancePeriod, now: Date): { start: string; end: string } {
  const today = spDateKey(now);
  if (period === "today") return { start: today, end: today };
  if (period === "7d") return { start: addDaysKey(today, -6), end: today };
  if (period === "30d") return { start: addDaysKey(today, -29), end: today };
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

export interface FinanceSummary {
  orderRevenueCents: number;
  completedOrders: number;
  ticketMedioCents: number;
  ordersByStatus: Record<OrderStatus, number>;
  revenueByFulfillment: Record<Fulfillment, number>;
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
): FinanceSummary {
  const { start, end } = periodRange(period, now);
  const inRange = (key: string) => key >= start && key <= end;
  const periodOrders = orders.filter((o) => inRange(spDateKey(new Date(o.created_at))));
  const completed = periodOrders.filter((o) => o.status === "completed");
  const periodEntries = entries.filter((e) => inRange(e.entry_date));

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
export function periodRangeLabel(period: FinancePeriod, now: Date): string {
  const { start, end } = periodRange(period, now);
  const year = end.slice(0, 4);
  if (period === "today") return `Hoje, ${dayMonthLabel(end)}/${year}`;
  if (period === "month") {
    return `De ${dayMonthLabel(start)} a ${dayMonthLabel(end)}/${year} (mês atual, até hoje)`;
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
