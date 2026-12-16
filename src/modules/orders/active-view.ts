/**
 * orders/active-view — Pedidos Ativos (lógica PURA, sem banco/Next/DOM).
 *
 * Canais reais do pedido (fulfillment): Mesas (table), Delivery e
 * Retirada (pickup). NÃO existe canal "Comandas" no sistema — nenhuma
 * aba inventada aqui. Contadores contam só o conjunto já carregado
 * pela página (listOrders), nunca estimativa.
 *
 * ATRASADO: pedido ABERTO cuja espera (agora - created_at) passou do
 * limiar. O limiar é o etaMinutes das configurações de pedidos do
 * restaurante (tenant_settings.menu_options.orders.etaMinutes, lido
 * via parseOrderSettings) quando configurado; sem ETA configurado,
 * vale LATE_AFTER_MINUTES (30 min). Pedido fechado nunca é atrasado.
 */
import type { MemberRole } from "@/lib/auth/roles";
import { isOpenStatus } from "@/modules/orders/list-view";
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";

/** Limiar de atraso quando o restaurante não configurou etaMinutes. */
export const LATE_AFTER_MINUTES = 30;

/** Valor de `?status=` que liga o filtro de atrasados (não é status do banco). */
export const LATE_STATUS_PARAM = "atrasados";

export function isLateStatusParam(value: string | null | undefined): boolean {
  return value === LATE_STATUS_PARAM;
}

/**
 * Limiar efetivo de atraso: etaMinutes válido (1–600, mesma faixa do
 * parseOrderSettings) manda; qualquer outro valor cai no padrão.
 */
export function lateThresholdMinutes(etaMinutes: number | null | undefined): number {
  return typeof etaMinutes === "number" &&
    Number.isInteger(etaMinutes) &&
    etaMinutes >= 1 &&
    etaMinutes <= 600
    ? etaMinutes
    : LATE_AFTER_MINUTES;
}

/** Minutos inteiros decorridos desde created_at (nunca negativo). */
export function elapsedMinutes(createdAt: string, nowMs: number): number {
  const createdMs = Date.parse(createdAt);
  if (!Number.isFinite(createdMs)) return 0;
  return Math.max(0, Math.floor((nowMs - createdMs) / 60_000));
}

/** "agora", "23 min", "1h05", "2h40" — espera legível de relance. */
export function formatElapsed(minutes: number): string {
  const total = Math.max(0, Math.floor(minutes));
  if (total < 1) return "agora";
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return `${hours}h${String(rest).padStart(2, "0")}`;
}

export interface TimedOrder {
  status: OrderStatus;
  created_at: string;
}

/** Aberto e esperando além do limiar (estritamente maior). */
export function isLateOrder(
  order: TimedOrder,
  nowMs: number,
  thresholdMinutes: number = LATE_AFTER_MINUTES,
): boolean {
  return isOpenStatus(order.status) && elapsedMinutes(order.created_at, nowMs) > thresholdMinutes;
}

export function countLateOrders(
  orders: readonly TimedOrder[],
  nowMs: number,
  thresholdMinutes: number = LATE_AFTER_MINUTES,
): number {
  return orders.filter((order) => isLateOrder(order, nowMs, thresholdMinutes)).length;
}

/* ---------------- canais (abas de Pedidos Ativos) ---------------- */

export interface OrderChannelTab {
  value: Fulfillment;
  label: string;
}

/** Abas por canal real, na ordem da operação presencial → entrega. */
export const ORDER_CHANNEL_TABS: readonly OrderChannelTab[] = [
  { value: "table", label: "Mesas" },
  { value: "delivery", label: "Delivery" },
  { value: "pickup", label: "Retirada" },
];

export interface OpenChannelCounts {
  table: number;
  delivery: number;
  pickup: number;
  total: number;
}

/** Abertos por canal, só do conjunto carregado (fechado não conta). */
export function countOpenByChannel(
  orders: readonly { status: OrderStatus; fulfillment: Fulfillment }[],
): OpenChannelCounts {
  const counts: OpenChannelCounts = { table: 0, delivery: 0, pickup: 0, total: 0 };
  for (const order of orders) {
    if (!isOpenStatus(order.status)) continue;
    counts[order.fulfillment] += 1;
    counts.total += 1;
  }
  return counts;
}

/**
 * Pedidos abertos de mesa para a grade compacta: ordenados por número
 * da mesa e, na mesma mesa, o mais antigo primeiro (quem espera mais
 * aparece antes). Um azulejo por pedido — mesa com dois pedidos
 * abertos mostra dois azulejos, sem esconder nenhum.
 */
export function openTableOrders<
  T extends TimedOrder & { fulfillment: Fulfillment; table_number: number | null },
>(orders: readonly T[]): T[] {
  return orders
    .filter((order) => order.fulfillment === "table" && isOpenStatus(order.status))
    .sort((a, b) => {
      const tableA = a.table_number ?? Number.MAX_SAFE_INTEGER;
      const tableB = b.table_number ?? Number.MAX_SAFE_INTEGER;
      if (tableA !== tableB) return tableA - tableB;
      return a.created_at.localeCompare(b.created_at);
    });
}

/** Âncora do card do pedido na lista (azulejo da mesa rola até ele). */
export function orderCardAnchorId(orderId: string): string {
  return `pedido-${orderId}`;
}

/* ---------------- ações rápidas (links reais, por papel) ---------------- */

export interface QuickActionAccess {
  /** Compartilhar o cardápio público: qualquer papel do painel. */
  menu: boolean;
  /** QR Codes das mesas (/manager/qr): dono/gerente/atendente. */
  qr: boolean;
  /** Tela da cozinha (/manager/kitchen): quem tem acesso à rota. */
  kitchen: boolean;
}

/**
 * Espelha canAccessManagerPath (lib/auth/roles): garçom/entregador/
 * cozinha não veem QR; garçom/entregador não veem a cozinha. Link que
 * a pessoa não pode abrir nem aparece — nada de botão morto.
 */
export function quickActionAccess(role: MemberRole): QuickActionAccess {
  const backOffice = role === "owner" || role === "manager" || role === "staff";
  return {
    menu: true,
    qr: backOffice,
    kitchen: backOffice || role === "kitchen",
  };
}
