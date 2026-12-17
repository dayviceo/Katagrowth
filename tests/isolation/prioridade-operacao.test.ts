import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ALERT_RENOTIFY_MS,
  allowedOrderActions,
  canOperateOrder,
  isOrderRelevantForAlert,
  nextStepLabel,
  pendingAlertCount,
  shouldShowGlobalAlert,
  type OperableOrder,
} from "@/modules/orders/operation";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

function order(overrides: Partial<OperableOrder>): OperableOrder {
  return {
    fulfillment: "table",
    status: "received",
    assigned_member_id: null,
    assignment_state: null,
    delivery_started_at: null,
    ...overrides,
  };
}

const WAITER = "waiter-1";
const COURIER = "courier-1";

describe("PRIORIDADE - operacao por funcao x tipo x status", () => {
  it("garcom aceita mesa nova, acompanha e leva; nao opera delivery nem cancela", () => {
    expect(allowedOrderActions("waiter", order({}), WAITER)).toContain("accept");
    expect(allowedOrderActions("waiter", order({ status: "preparing" }), WAITER)).toEqual(["nudge"]);
    expect(
      allowedOrderActions(
        "waiter",
        order({ status: "ready", assigned_member_id: WAITER, assignment_state: "awaiting_accept" }),
        WAITER,
      ),
    ).toEqual(["accept_assignment", "decline_assignment"]);
    expect(
      allowedOrderActions(
        "waiter",
        order({
          status: "ready",
          assigned_member_id: WAITER,
          assignment_state: "accepted",
          delivery_started_at: "2026-12-16T07:40:00.000Z",
        }),
        WAITER,
      ),
    ).toEqual(["complete"]);
    expect(allowedOrderActions("waiter", order({ status: "ready" }), WAITER)).toEqual(["take_ready"]);
    // Delivery e retirada nao sao do garcom, em nenhum status.
    for (const status of ["received", "accepted", "preparing", "ready"] as const) {
      expect(allowedOrderActions("waiter", order({ fulfillment: "delivery", status }), WAITER)).toEqual([]);
      expect(allowedOrderActions("waiter", order({ fulfillment: "pickup", status }), WAITER)).toEqual([]);
    }
    expect(canOperateOrder("waiter", order({}), WAITER, "cancel")).toBe(false);
    expect(canOperateOrder("waiter", order({ status: "preparing" }), WAITER, "ready")).toBe(false);
  });

  it("entregador aceita delivery novo, retira e entrega; nao opera mesa nem cancela", () => {
    const delivery = (o: Partial<OperableOrder>) => order({ fulfillment: "delivery", ...o });
    expect(allowedOrderActions("courier", delivery({}), COURIER)).toContain("accept");
    expect(allowedOrderActions("courier", delivery({ status: "accepted" }), COURIER)).toEqual(["nudge"]);
    expect(
      allowedOrderActions(
        "courier",
        delivery({ status: "ready", assigned_member_id: COURIER, assignment_state: "awaiting_accept" }),
        COURIER,
      ),
    ).toEqual(["accept_assignment", "decline_assignment"]);
    expect(allowedOrderActions("courier", delivery({ status: "ready" }), COURIER)).toEqual(["take_ready"]);
    for (const status of ["received", "accepted", "preparing", "ready"] as const) {
      expect(allowedOrderActions("courier", order({ status }), COURIER)).toEqual([]);
      expect(allowedOrderActions("courier", order({ fulfillment: "pickup", status }), COURIER)).toEqual([]);
    }
    expect(canOperateOrder("courier", delivery({}), COURIER, "cancel")).toBe(false);
  });

  it("cozinha aceita/prepara/pronto e entrega retirada; nao cancela nem conclui mesa/delivery", () => {
    expect(allowedOrderActions("kitchen", order({}), null)).toEqual(["accept"]);
    expect(allowedOrderActions("kitchen", order({ status: "accepted" }), null)).toEqual(["prepare"]);
    expect(allowedOrderActions("kitchen", order({ status: "preparing" }), null)).toEqual(["ready"]);
    expect(allowedOrderActions("kitchen", order({ fulfillment: "pickup", status: "ready" }), null)).toEqual([
      "complete",
    ]);
    expect(allowedOrderActions("kitchen", order({ status: "ready" }), null)).toEqual([]);
    expect(
      allowedOrderActions("kitchen", order({ fulfillment: "delivery", status: "ready" }), null),
    ).toEqual([]);
    expect(canOperateOrder("kitchen", order({}), null, "cancel")).toBe(false);
  });

  it("dono/gerente/atendente operam tudo e cancelam; concluido/cancelado nao tem acao", () => {
    for (const role of ["owner", "manager", "staff"] as const) {
      expect(allowedOrderActions(role, order({}), "m1")).toEqual(["accept", "cancel"]);
      expect(allowedOrderActions(role, order({ fulfillment: "delivery", status: "ready" }), "m1")).toEqual([
        "complete",
        "cancel",
      ]);
      expect(allowedOrderActions(role, order({ status: "completed" }), "m1")).toEqual([]);
      expect(allowedOrderActions(role, order({ status: "cancelled" }), "m1")).toEqual([]);
    }
  });

  it("atribuicao de outro colega nao da acao para mim", () => {
    const readyOther = order({
      status: "ready",
      assigned_member_id: "outro-garcom",
      assignment_state: "awaiting_accept",
    });
    expect(allowedOrderActions("waiter", readyOther, WAITER)).toEqual([]);
  });
});

describe("PRIORIDADE - alerta global relevante por funcao", () => {
  it("dono/gerente/atendente: todo pedido novo + pronto sem responsavel", () => {
    for (const role of ["owner", "manager", "staff"] as const) {
      expect(isOrderRelevantForAlert(role, order({}), "m1")).toBe(true);
      expect(isOrderRelevantForAlert(role, order({ fulfillment: "delivery" }), "m1")).toBe(true);
      expect(isOrderRelevantForAlert(role, order({ fulfillment: "pickup" }), "m1")).toBe(true);
      expect(isOrderRelevantForAlert(role, order({ status: "ready" }), "m1")).toBe(true);
      expect(
        isOrderRelevantForAlert(role, order({ status: "ready", assigned_member_id: WAITER }), "m1"),
      ).toBe(false);
      expect(isOrderRelevantForAlert(role, order({ status: "preparing" }), "m1")).toBe(false);
    }
  });

  it("cozinha: novo para aceitar e aceito aguardando preparo", () => {
    expect(isOrderRelevantForAlert("kitchen", order({}), null)).toBe(true);
    expect(isOrderRelevantForAlert("kitchen", order({ fulfillment: "delivery", status: "accepted" }), null)).toBe(true);
    expect(isOrderRelevantForAlert("kitchen", order({ status: "preparing" }), null)).toBe(false);
    expect(isOrderRelevantForAlert("kitchen", order({ status: "ready" }), null)).toBe(false);
  });

  it("garcom: mesa nova, pronta dele aguardando aceite e pronta sem dono; delivery nunca", () => {
    expect(isOrderRelevantForAlert("waiter", order({}), WAITER)).toBe(true);
    expect(isOrderRelevantForAlert("waiter", order({ fulfillment: "delivery" }), WAITER)).toBe(false);
    expect(
      isOrderRelevantForAlert(
        "waiter",
        order({ status: "ready", assigned_member_id: WAITER, assignment_state: "awaiting_accept" }),
        WAITER,
      ),
    ).toBe(true);
    expect(isOrderRelevantForAlert("waiter", order({ status: "ready" }), WAITER)).toBe(true);
    expect(
      isOrderRelevantForAlert(
        "waiter",
        order({ status: "ready", assigned_member_id: "outro", assignment_state: "awaiting_accept" }),
        WAITER,
      ),
    ).toBe(false);
    expect(isOrderRelevantForAlert("waiter", order({ status: "preparing" }), WAITER)).toBe(false);
  });

  it("entregador: delivery novo e pronto dele/sem dono; mesa nunca", () => {
    expect(isOrderRelevantForAlert("courier", order({ fulfillment: "delivery" }), COURIER)).toBe(true);
    expect(isOrderRelevantForAlert("courier", order({}), COURIER)).toBe(false);
    expect(
      isOrderRelevantForAlert(
        "courier",
        order({
          fulfillment: "delivery",
          status: "ready",
          assigned_member_id: COURIER,
          assignment_state: "awaiting_accept",
        }),
        COURIER,
      ),
    ).toBe(true);
  });

  it("badge conta so pendencias da funcao; dispensar nao apaga e volta em 60s", () => {
    const orders = [
      order({}),
      order({ fulfillment: "delivery" }),
      order({ status: "preparing" }),
      order({ status: "ready", assigned_member_id: WAITER, assignment_state: "awaiting_accept" }),
    ];
    expect(pendingAlertCount("owner", orders, "m1")).toBe(2);
    expect(pendingAlertCount("waiter", orders, WAITER)).toBe(2);
    expect(pendingAlertCount("courier", orders, COURIER)).toBe(1);
    expect(pendingAlertCount("kitchen", orders, null)).toBe(2);

    const novo = { ...order({}), id: "pedido-1" };
    const t0 = 1_000_000;
    expect(shouldShowGlobalAlert("waiter", novo, WAITER, {}, t0)).toBe(true);
    expect(shouldShowGlobalAlert("waiter", novo, WAITER, { "pedido-1": t0 }, t0 + 30_000)).toBe(false);
    expect(
      shouldShowGlobalAlert("waiter", novo, WAITER, { "pedido-1": t0 }, t0 + ALERT_RENOTIFY_MS),
    ).toBe(true);
    // Aceito deixa de ser relevante: nao volta.
    const aceito = { ...order({ status: "accepted" }), id: "pedido-1" };
    expect(shouldShowGlobalAlert("waiter", aceito, WAITER, {}, t0 + ALERT_RENOTIFY_MS)).toBe(false);
  });

  it("proximo passo claro por status", () => {
    expect(nextStepLabel(order({}))).toContain("Aguardando aceite");
    expect(nextStepLabel(order({ status: "accepted" }))).toContain("cozinha começar o preparo");
    expect(nextStepLabel(order({ status: "preparing" }))).toContain("Cozinha preparando");
    expect(nextStepLabel(order({ status: "ready" }))).toContain("Aguardando garçom disponível");
    expect(
      nextStepLabel(order({ fulfillment: "delivery", status: "ready" })),
    ).toContain("Aguardando entregador disponível");
    expect(
      nextStepLabel(
        order({ status: "ready", assigned_member_id: WAITER, assignment_state: "awaiting_accept" }),
        "Ana",
      ),
    ).toContain("Aguardando Ana aceitar");
    expect(nextStepLabel(order({ fulfillment: "pickup", status: "ready" }))).toContain("retirar no balcão");
  });
});

describe("PRIORIDADE - fiacao no servidor e nas telas (estatico)", () => {
  it("actions conferem allowedOrderActions no servidor, nao so escondem botao", () => {
    const ordersActions = read("src/app/(manager)/manager/orders/actions.ts");
    expect(ordersActions).toContain("allowedOrderActions(manager.role, order, manager.member.id)");
    expect(ordersActions).toContain("operateOrderAction");
    expect(ordersActions).toContain("requestOrderAttention");
    const kitchenActions = read("src/app/(manager)/manager/kitchen/actions.ts");
    expect(kitchenActions).toContain("allowedOrderActions(manager.role, order, manager.member.id)");
    const teamService = read("src/modules/team/service.ts");
    expect(teamService).toContain("Garçom só opera pedidos de mesa");
    expect(teamService).toContain("requestOrderAttention");
    expect(teamService).toContain("order.attention_requested");
  });

  it("alerta global montado no layout com badge, polling e dispensa que volta", () => {
    const layout = read("src/app/(manager)/layout.tsx");
    expect(layout).toContain("GlobalOrderAlert");
    // Parte B: badge mora na navegacao cliente (ManagerNav), montada
    // pelo layout; o atributo que o alerta atualiza segue o mesmo.
    expect(layout).toContain("ManagerNav");
    expect(read("src/components/manager/ManagerNav.tsx")).toContain("data-orders-badge");
    const alert = read("src/modules/orders/components/GlobalOrderAlert.tsx");
    expect(alert).toContain("/api/manager/order-alerts");
    expect(alert).toContain("ALERT_POLL_MS");
    expect(alert).toContain("ALERT_RENOTIFY_MS");
    expect(alert).toContain("operateOrderAction");
    // Sem duplicar som/alerta nas telas que ja sao prioridade.
    expect(alert).toContain('pathname === "/manager/orders"');
    expect(alert).toContain('pathname === "/manager/kitchen"');
    const route = read("src/app/api/manager/order-alerts/route.ts");
    expect(route).toContain('export const runtime = "edge"');
    // Sessao enxuta de polling (P0-1): tenant/funcao do vinculo, sem
    // getCurrentManager completo a cada 8s.
    expect(route).toContain("getPollingMember");
    expect(route).toContain("isOrderRelevantForAlert");
  });

  it("tela do garcom/entregador tem fila completa com aceitar e chamar atencao", () => {
    const screen = read("src/modules/team/components/DeliveryScreen.tsx");
    expect(screen).toContain("queueNew");
    expect(screen).toContain("queuePreparing");
    expect(screen).toContain("Aceitar pedido da mesa");
    expect(screen).toContain("Aceitar delivery");
    expect(screen).toContain("Chamar atenção da cozinha");
    expect(screen).toContain("nextStepLabel");
    const ordersPage = read("src/app/(manager)/manager/orders/page.tsx");
    expect(ordersPage).toContain("allowedOrderActions(role, order, memberId)");
    expect(ordersPage).toContain("nextStepLabel");
  });
});
