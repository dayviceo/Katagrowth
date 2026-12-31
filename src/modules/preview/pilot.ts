/** Sprint 1 preview real: logica pura da UX aprovada no piloto.
 * Sem banco/Next: ordena a fila "precisa de você" do Hoje, rotula a
 * proxima acao de cada pedido e decide os portoes dos 4 passos do
 * checkout do Cliente. Preco/pedido continuam no servidor existente
 * (/api/orders recalcula do banco); aqui so apresentacao e portao. */
import { nextStepLabel, type DashboardOrder } from "@/modules/dashboard/dashboard";
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";

export const PREVIEW_STEPS = ["Escolher", "Receber", "Dados", "Pagar"] as const;

export interface QueueItem {
  order: DashboardOrder;
  actionLabel: string;
  action: "accept" | "prepare" | "ready" | "complete" | null;
  waitMinutes: number;
  late: boolean;
}

const ACTION_FOR: Partial<Record<OrderStatus, QueueItem["action"]>> = {
  received: "accept",
  accepted: "prepare",
  preparing: "ready",
  ready: "complete",
};

/** Fila do Hoje: aberto mais antigo primeiro (quem espera ha mais
 * tempo pede acao primeiro); atraso = espera >= 20 min. */
export function nextActionQueue(orders: DashboardOrder[], now: Date): QueueItem[] {
  return orders
    .filter((o) => o.status !== "completed" && o.status !== "cancelled")
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((order) => {
      const waitMinutes = Math.max(
        0,
        Math.floor((now.getTime() - new Date(order.created_at).getTime()) / 60000),
      );
      return {
        order,
        actionLabel: nextStepLabel(order),
        action: ACTION_FOR[order.status] ?? null,
        waitMinutes,
        late: waitMinutes >= 20,
      };
    });
}

export type OrderFilter = "novos" | "cozinha" | "prontos" | "entrega" | "concluidos" | "todos";
export const ORDER_FILTERS: { key: OrderFilter; label: string }[] = [
  { key: "novos", label: "Novos" },
  { key: "cozinha", label: "Cozinha" },
  { key: "prontos", label: "Prontos" },
  { key: "entrega", label: "Entrega" },
  { key: "concluidos", label: "Concluídos" },
  { key: "todos", label: "Todos" },
];

export function filterOrders(orders: DashboardOrder[], filter: OrderFilter): DashboardOrder[] {
  switch (filter) {
    case "novos":
      return orders.filter((o) => o.status === "received");
    case "cozinha":
      return orders.filter((o) => o.status === "accepted" || o.status === "preparing");
    case "prontos":
      return orders.filter((o) => o.status === "ready" && o.fulfillment !== "delivery");
    case "entrega":
      return orders.filter((o) => o.status === "ready" && o.fulfillment === "delivery");
    case "concluidos":
      return orders.filter((o) => o.status === "completed");
    default:
      return orders.filter((o) => o.status !== "cancelled");
  }
}

export interface CheckoutGateInput {
  itemCount: number;
  fulfillment: Fulfillment | null;
  tableChosen: boolean;
  zoneChosen: boolean;
  name: string;
  phone: string;
  street: string;
  number: string;
  district: string;
}

/** Portao de cada passo: devolve o motivo visivel ou null se pode avancar. */
export function checkoutGate(step: number, input: CheckoutGateInput): string | null {
  if (step === 1) return input.itemCount > 0 ? null : "Escolha um item pra continuar";
  if (step === 2) {
    if (!input.fulfillment) return "Escolha como você quer receber";
    if (input.fulfillment === "table" && !input.tableChosen) return "Escolha a sua mesa";
    if (input.fulfillment === "delivery" && !input.zoneChosen)
      return "Escolha o bairro (zona de entrega)";
    return null;
  }
  if (step === 3) {
    if (input.name.trim().length < 2) return "Informe seu nome";
    if (input.phone.replace(/\D/g, "").length < 10) return "Informe o WhatsApp com DDD";
    if (input.fulfillment === "delivery") {
      if (!input.street.trim()) return "Informe a rua";
      if (!input.number.trim()) return "Informe o número";
      if (!input.district.trim()) return "Informe o bairro";
    }
    return null;
  }
  return null;
}

export function checkoutTotals(input: {
  subtotalCents: number;
  feeCents: number;
  discountCents: number;
}): { totalCents: number } {
  return {
    totalCents: Math.max(0, input.subtotalCents - input.discountCents) + input.feeCents,
  };
}
