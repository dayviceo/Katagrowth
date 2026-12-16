/**
 * finance - calculo puro do Financeiro do Manager (2026-12-15).
 * Somente dados reais: receita vem de pedidos CONCLUIDOS (completed);
 * despesas/outras receitas vem de lancamentos manuais. Nenhum numero
 * inventado. Datas de pedido agrupadas no fuso America/Sao_Paulo.
 */
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";

export type FinancePeriod = "today" | "7d" | "30d" | "month";
export const FINANCE_PERIODS: { value: FinancePeriod; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "month", label: "Mes atual" },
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

/** Data (YYYY-MM-DD) de um instante no fuso de Sao Paulo. */
export function spDateKey(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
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
  expensesByCategory: { category: string; totalCents: number }[];
  totalRevenueCents: number;
  resultCents: number;
  marginPercent: number | null;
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
    expensesByCategory,
    totalRevenueCents,
    resultCents,
    marginPercent: totalRevenueCents > 0 ? Math.round((resultCents / totalRevenueCents) * 1000) / 10 : null,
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
 * Dia sem receita = 0 (sem barra). Dia com receita tem minimo visual
 * de 10% para nao sumir ao lado de um dia forte; acima disso e
 * proporcional ao maior dia. O valor exato vai no rotulo/title.
 */
export function dailyBarHeightPercent(revenueCents: number, maxRevenueCents: number): number {
  if (revenueCents <= 0 || maxRevenueCents <= 0) return 0;
  return Math.max(10, Math.round((revenueCents / maxRevenueCents) * 100));
}
