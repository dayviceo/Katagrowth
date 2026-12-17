/**
 * orders/operation - PRIORIDADE GLOBAL E OPERACAO POR FUNCAO
 * (relato do Dayvidson 2026-12-16 04:36 -03: pedido de mesa apareceu
 * só na tela Pedidos do garçom, sem ação possível para ele).
 *
 * Logica PURA (sem banco, sem Next), usada na tela E no servidor:
 * quem pode fazer o que em cada pedido (função x tipo x status),
 * qual pedido e relevante para o alerta global de cada função, e o
 * texto do próximo passo. Esconder botão não basta: as actions
 * conferem allowedOrderActions() no servidor antes de gravar.
 *
 * Matriz resumida:
 * - dono/gerente/atendente: aceitar, preparar, pronto, concluir,
 *   cancelar (modal), reatribuir — todos os tipos.
 * - cozinha: aceitar, preparar, pronto, entregar retirada no balcão.
 *   Não cancela, não conclui mesa/delivery (quem leva conclui).
 * - garçom: SO mesa — aceitar pedido novo da mesa, chamar atenção da
 *   cozinha se demorar, aceitar/recusar atribuição do pronto, pegar
 *   pronto sem dono, indo levar, entregue. Não cancela, não opera
 *   delivery/retirada, não mexe em financeiro/configuração.
 * - entregador: SO delivery — aceitar delivery novo, chamar atenção,
 *   aceitar/recusar atribuição, pegar pronto sem dono, retirar no
 *   balcão/saiu para entrega, entregue. Não cancela, não opera mesa.
 */
import { MEMBER_ROLES, type MemberRole } from "@/lib/auth/roles";
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";

export type OrderAction =
  | "accept"
  | "prepare"
  | "ready"
  | "complete"
  | "cancel"
  | "accept_assignment"
  | "decline_assignment"
  | "take_ready"
  | "nudge";

export const ORDER_ACTION_LABELS: Record<OrderAction, string> = {
  accept: "Aceitar pedido",
  prepare: "Comecar preparo",
  ready: "Marcar pronto",
  complete: "Concluir / entregar",
  cancel: "Cancelar",
  accept_assignment: "Aceitar e indo levar",
  decline_assignment: "Recusar",
  take_ready: "Pegar este pedido",
  nudge: "Chamar atenção da cozinha",
};

/** Campos minimos para decidir permissão/relevancia (sem itens). */
export interface OperableOrder {
  fulfillment: Fulfillment;
  status: OrderStatus;
  assigned_member_id: string | null;
  assignment_state?: "awaiting_accept" | "accepted" | null;
  delivery_started_at?: string | null;
}

const FRONT_OF_HOUSE: MemberRole[] = ["owner", "manager", "staff"];

/** Função que leva cada tipo quando pronto (mesa->garçom etc.). */
export function carrierRoleFor(fulfillment: Fulfillment): "waiter" | "courier" | null {
  if (fulfillment === "table") return "waiter";
  if (fulfillment === "delivery") return "courier";
  return null;
}

/**
 * Acoes que ESTA pessoa pode executar NESTE pedido agora.
 * memberId = tenant_members.id de quem esta logado (para atribuição).
 */
export function allowedOrderActions(
  role: MemberRole,
  order: OperableOrder,
  memberId: string | null,
): OrderAction[] {
  const { fulfillment, status } = order;
  if (status === "completed" || status === "cancelled") return [];
  const actions: OrderAction[] = [];
  const mine = memberId !== null && order.assigned_member_id === memberId;

  if (FRONT_OF_HOUSE.includes(role)) {
    if (status === "received") actions.push("accept");
    if (status === "accepted") actions.push("prepare");
    if (status === "preparing") actions.push("ready");
    if (status === "ready") actions.push("complete");
    actions.push("cancel");
    return actions;
  }

  if (role === "kitchen") {
    if (status === "received") actions.push("accept");
    if (status === "accepted") actions.push("prepare");
    if (status === "preparing") actions.push("ready");
    // Retirada pronta: cozinha/atendente entrega no balcão. Mesa e
    // delivery prontos quem conclui e quem leva (garçom/entregador).
    if (status === "ready" && fulfillment === "pickup") actions.push("complete");
    return actions;
  }

  if (role === "waiter" || role === "courier") {
    // Garçom só opera mesa; entregador só opera delivery. Retirada
    // não é de nenhum dos dois (balcão: cozinha/atendente).
    if (carrierRoleFor(fulfillment) !== role) return [];
    if (status === "received") actions.push("accept");
    if (status === "accepted" || status === "preparing") actions.push("nudge");
    if (status === "ready") {
      if (mine && !order.delivery_started_at) {
        actions.push("accept_assignment");
        if (order.assignment_state === "awaiting_accept") actions.push("decline_assignment");
      } else if (mine && order.delivery_started_at) {
        actions.push("complete");
      } else if (!order.assigned_member_id) {
        actions.push("take_ready");
      }
    }
    return actions;
  }

  return actions;
}

export function canOperateOrder(
  role: MemberRole,
  order: OperableOrder,
  memberId: string | null,
  action: OrderAction,
): boolean {
  return allowedOrderActions(role, order, memberId).includes(action);
}

/**
 * Pedido relevante para o ALERTA GLOBAL desta pessoa (qualquer aba):
 * - dono/gerente/atendente: todo pedido novo + pronto sem responsável
 *   (mesa/delivery esperando quem leve).
 * - cozinha: pedido novo para aceitar + aceito aguardando preparo.
 * - garçom: mesa nova + mesa pronta atribuida a ele aguardando aceite
 *   + mesa pronta sem dono (pode pegar).
 * - entregador: idem para delivery.
 */
export function isOrderRelevantForAlert(
  role: MemberRole,
  order: OperableOrder,
  memberId: string | null,
): boolean {
  const { fulfillment, status } = order;
  if (FRONT_OF_HOUSE.includes(role)) {
    if (status === "received") return true;
    return status === "ready" && carrierRoleFor(fulfillment) !== null && !order.assigned_member_id;
  }
  if (role === "kitchen") {
    return status === "received" || status === "accepted";
  }
  if (role === "waiter" || role === "courier") {
    if (carrierRoleFor(fulfillment) !== role) return false;
    if (status === "received") return true;
    if (status !== "ready" || order.delivery_started_at) return false;
    if (!order.assigned_member_id) return true;
    return (
      memberId !== null &&
      order.assigned_member_id === memberId &&
      order.assignment_state === "awaiting_accept"
    );
  }
  return false;
}

/**
 * Funcoes que recebem PUSH de pedido novo (app fechado): a mesma
 * relevancia do alerta global para um pedido recem-recebido —
 * dono/gerente/atendente/cozinha sempre, garçom se mesa, entregador
 * se delivery, nenhum dos dois em retirada. Puro para testar.
 */
export function newOrderPushRoles(fulfillment: Fulfillment): MemberRole[] {
  return MEMBER_ROLES.filter((role) =>
    isOrderRelevantForAlert(
      role,
      { fulfillment, status: "received", assigned_member_id: null },
      null,
    ),
  );
}

/** Quantos pedidos pendentes para o badge do topo (Pedidos). */
export function pendingAlertCount(
  role: MemberRole,
  orders: OperableOrder[],
  memberId: string | null,
): number {
  return orders.filter((o) => isOrderRelevantForAlert(role, o, memberId)).length;
}

/** Intervalo para o alerta dispensado voltar se continuar pendente. */
export const ALERT_RENOTIFY_MS = 60_000;
/** Polling leve do alerta global (mesmo ritmo das telas de operação). */
export const ALERT_POLL_MS = 8_000;

/**
 * Dispensar não apaga a pendencia: o alerta some agora, o badge
 * continua, e o alerta volta depois de ALERT_RENOTIFY_MS se o pedido
 * continuar relevante (sem aceite). Puro para testar.
 */
export function shouldShowGlobalAlert(
  role: MemberRole,
  order: OperableOrder & { id: string },
  memberId: string | null,
  dismissedAt: Record<string, number>,
  now: number,
): boolean {
  if (!isOrderRelevantForAlert(role, order, memberId)) return false;
  const dismissed = dismissedAt[order.id];
  if (dismissed === undefined) return true;
  return now - dismissed >= ALERT_RENOTIFY_MS;
}

/** Texto claro de quem e o próximo passo (todas as telas). */
export function nextStepLabel(order: OperableOrder, assigneeName?: string | null): string {
  const carrier = order.fulfillment === "table" ? "garçom" : "entregador";
  switch (order.status) {
    case "received":
      return order.fulfillment === "table"
        ? "Aguardando aceite — cozinha, atendente ou garçom da mesa."
        : order.fulfillment === "delivery"
          ? "Aguardando aceite — cozinha, atendente ou entregador."
          : "Aguardando aceite — cozinha ou atendente.";
    case "accepted":
      return "Aceito. Aguardando a cozinha começar o preparo.";
    case "preparing":
      return order.fulfillment === "pickup"
        ? "Cozinha preparando. Depois, cliente retira no balcão."
        : `Cozinha preparando. Depois, o ${carrier} leva.`;
    case "ready":
      if (order.fulfillment === "pickup") return "Pronto. Aguardando o cliente retirar no balcão.";
      if (!order.assigned_member_id) return `Pronto. Aguardando ${carrier} disponível para levar.`;
      if (order.delivery_started_at) {
        return order.fulfillment === "table"
          ? `${assigneeName ?? "Garçom"} está levando para a mesa.`
          : `${assigneeName ?? "Entregador"} saiu para entrega.`;
      }
      return `Pronto. Aguardando ${assigneeName ?? carrier} aceitar e levar.`;
    case "completed":
      return "Concluido.";
    case "cancelled":
      return "Cancelado.";
  }
}

/** Destino curto e legível do pedido (alerta, filas, cards). */
export function orderDestinationLabel(order: {
  fulfillment: Fulfillment;
  table_number?: number | null;
  table_selection?: "qr" | "manual" | null;
  delivery_address?: string | null;
}): string {
  if (order.fulfillment === "table") {
    return `MESA ${order.table_number ?? "?"}${order.table_selection === "manual" ? " (escolhida pelo cliente — conferir)" : ""}`;
  }
  if (order.fulfillment === "delivery") {
    return order.delivery_address ? `DELIVERY — ${order.delivery_address}` : "DELIVERY";
  }
  return "RETIRADA NO BALCAO";
}
