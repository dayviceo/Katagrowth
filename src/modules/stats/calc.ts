/**
 * stats/calc - Estatisticas inteligente (P1 2026-12-17). Calculo puro
 * sobre pedidos reais do periodo; sem dado = null/"insuficiente",
 * nunca numero inventado. Fuso America/Sao_Paulo.
 */
import { periodRange, spDateKey, type CustomRange, type FinancePeriod } from "@/modules/finance/calc";

export interface StatsOrder {
  id: string;
  status: string;
  fulfillment: string;
  total_cents: number;
  table_id: string | null;
  rating: number | null;
  rating_comment: string | null;
  rated_at: string | null;
  cancel_reason: string | null;
  cancelled_by: string | null;
  created_at: string;
}
export interface StatusEvent { order_id: string; to_status: string; created_at: string }

const hourFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23",
});
export function spHour(instant: Date): number {
  return Number(hourFmt.format(instant)) % 24;
}
export function spWeekday(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=domingo
}

export interface StatsSummary {
  orders: number;
  completed: number;
  revenueCents: number;
  ticketCents: number | null;
  /** heatmap[diaSemana 0-6][hora 0-23] = pedidos (todos, menos cancelados? nao: todos criados) */
  heatmap: number[][];
  peak: { weekday: number; hour: number; orders: number } | null;
  prepMinutesAvg: number | null; prepSample: number;
  deliveryMinutesAvg: number | null; deliverySample: number;
  cancelled: number; cancelPercent: number | null;
  cancelReasons: { reason: string; count: number }[];
  cancelledBy: { customer: number; restaurant: number; unknown: number };
  ratingAvg: number | null; ratingCount: number;
  lowRatings: { rating: number; comment: string | null; rated_at: string | null }[];
  tableTurns: number | null; tablesUsed: number;
}

function avgMinutes(pairs: [number, number][]): number | null {
  const valid = pairs.filter(([a, b]) => b > a && b - a < 12 * 3600_000);
  if (valid.length === 0) return null;
  return Math.round(valid.reduce((n, [a, b]) => n + (b - a) / 60000, 0) / valid.length);
}

export function summarizeStats(orders: StatsOrder[], events: StatusEvent[]): StatsSummary {
  const completed = orders.filter((o) => o.status === "completed");
  const cancelledOrders = orders.filter((o) => o.status === "cancelled");
  const revenueCents = completed.reduce((n, o) => n + o.total_cents, 0);
  const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
  for (const o of orders) {
    const at = new Date(o.created_at);
    heatmap[spWeekday(spDateKey(at))][spHour(at)] += 1;
  }
  let peak: StatsSummary["peak"] = null;
  heatmap.forEach((row, weekday) => row.forEach((count, hour) => {
    if (count > 0 && (!peak || count > peak.orders)) peak = { weekday, hour, orders: count };
  }));

  const byOrder = new Map<string, StatusEvent[]>();
  for (const e of events) {
    const list = byOrder.get(e.order_id) ?? [];
    list.push(e); byOrder.set(e.order_id, list);
  }
  const prepPairs: [number, number][] = [];
  const deliveryPairs: [number, number][] = [];
  for (const o of orders) {
    const evs = (byOrder.get(o.id) ?? []).slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
    const at = (s: string) => evs.find((e) => e.to_status === s)?.created_at;
    const start = at("preparing") ?? at("accepted") ?? o.created_at;
    const readyAt = at("ready");
    const completedAt = at("completed");
    if (readyAt) prepPairs.push([Date.parse(start), Date.parse(readyAt)]);
    else if (completedAt && o.fulfillment !== "delivery") prepPairs.push([Date.parse(start), Date.parse(completedAt)]);
    if (o.fulfillment === "delivery" && readyAt && completedAt) {
      deliveryPairs.push([Date.parse(readyAt), Date.parse(completedAt)]);
    }
  }

  const reasonMap = new Map<string, number>();
  for (const o of cancelledOrders) {
    const r = (o.cancel_reason ?? "").trim() || "Sem motivo registrado";
    reasonMap.set(r, (reasonMap.get(r) ?? 0) + 1);
  }
  const rated = orders.filter((o) => o.rating !== null);
  const tableOrders = completed.filter((o) => o.fulfillment === "table" && o.table_id);
  const tablesUsed = new Set(tableOrders.map((o) => o.table_id)).size;

  return {
    orders: orders.length,
    completed: completed.length,
    revenueCents,
    ticketCents: completed.length ? Math.round(revenueCents / completed.length) : null,
    heatmap, peak,
    prepMinutesAvg: avgMinutes(prepPairs), prepSample: prepPairs.length,
    deliveryMinutesAvg: avgMinutes(deliveryPairs), deliverySample: deliveryPairs.length,
    cancelled: cancelledOrders.length,
    cancelPercent: orders.length ? Math.round((cancelledOrders.length / orders.length) * 1000) / 10 : null,
    cancelReasons: [...reasonMap.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    cancelledBy: {
      customer: cancelledOrders.filter((o) => o.cancelled_by === "customer").length,
      restaurant: cancelledOrders.filter((o) => o.cancelled_by === "restaurant").length,
      unknown: cancelledOrders.filter((o) => !o.cancelled_by).length,
    },
    ratingAvg: rated.length ? Math.round((rated.reduce((n, o) => n + (o.rating ?? 0), 0) / rated.length) * 10) / 10 : null,
    ratingCount: rated.length,
    lowRatings: rated.filter((o) => (o.rating ?? 5) <= 2)
      .sort((a, b) => (b.rated_at ?? b.created_at).localeCompare(a.rated_at ?? a.created_at))
      .slice(0, 5)
      .map((o) => ({ rating: o.rating as number, comment: o.rating_comment, rated_at: o.rated_at })),
    tableTurns: tablesUsed > 0 ? Math.round((tableOrders.length / tablesUsed) * 10) / 10 : null,
    tablesUsed,
  };
}

/** Intervalo imediatamente anterior, mesma duracao (comparacao honesta). */
export function previousRange(period: FinancePeriod, now: Date, custom?: CustomRange | null) {
  const { start, end } = periodRange(period, now, custom);
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  const prevEnd = new Date(Date.parse(start) - 86400000).toISOString().slice(0, 10);
  const prevStart = new Date(Date.parse(prevEnd) - (days - 1) * 86400000).toISOString().slice(0, 10);
  return { start: prevStart, end: prevEnd };
}

export function deltaPercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
