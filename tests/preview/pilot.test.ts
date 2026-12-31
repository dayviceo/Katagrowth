import { describe, expect, it } from "vitest";
import { checkoutGate, checkoutTotals, filterOrders, nextActionQueue } from "@/modules/preview/pilot";
import type { DashboardOrder } from "@/modules/dashboard/dashboard";

function order(p: Partial<DashboardOrder>): DashboardOrder {
  return {
    id: "1", short_code: "A1", status: "received", fulfillment: "delivery",
    table_number: null, customer_name: "Ana", total_cents: 1000,
    created_at: "2026-12-30T15:00:00Z", items: [], ...p,
  };
}

describe("preview piloto - fila do Hoje", () => {
  it("ordena mais antigo primeiro, exclui fechados, marca atraso", () => {
    const now = new Date("2026-12-30T15:30:00Z");
    const q = nextActionQueue([
      order({ id: "b", created_at: "2026-12-30T15:20:00Z", status: "preparing" }),
      order({ id: "a", created_at: "2026-12-30T15:00:00Z" }),
      order({ id: "c", status: "completed" }),
      order({ id: "d", status: "cancelled" }),
    ], now);
    expect(q.map((i) => i.order.id)).toEqual(["a", "b"]);
    expect(q[0]).toMatchObject({ action: "accept", waitMinutes: 30, late: true });
    expect(q[1].action).toBe("ready");
  });
  it("filtros de Pedidos contam por etapa/canal", () => {
    const all = [
      order({ id: "1", status: "received" }),
      order({ id: "2", status: "preparing" }),
      order({ id: "3", status: "ready", fulfillment: "pickup" }),
      order({ id: "4", status: "ready", fulfillment: "delivery" }),
      order({ id: "5", status: "completed" }),
    ];
    expect(filterOrders(all, "novos")).toHaveLength(1);
    expect(filterOrders(all, "cozinha")).toHaveLength(1);
    expect(filterOrders(all, "prontos")).toHaveLength(1);
    expect(filterOrders(all, "entrega")).toHaveLength(1);
    expect(filterOrders(all, "concluidos")).toHaveLength(1);
  });
});

describe("preview piloto - checkout 4 passos", () => {
  const base = { itemCount: 1, fulfillment: "delivery" as const, tableChosen: false,
    zoneChosen: true, name: "Ana", phone: "47999998888", street: "Rua A", number: "10", district: "Velha" };
  it("portoes com motivo visivel", () => {
    expect(checkoutGate(1, { ...base, itemCount: 0 })).toMatch(/item/);
    expect(checkoutGate(2, { ...base, zoneChosen: false })).toMatch(/bairro/);
    expect(checkoutGate(2, { ...base, fulfillment: "table", tableChosen: false })).toMatch(/mesa/);
    expect(checkoutGate(3, { ...base, phone: "123" })).toMatch(/WhatsApp/);
    expect(checkoutGate(3, base)).toBeNull();
    expect(checkoutGate(3, { ...base, fulfillment: "pickup", street: "", number: "", district: "" })).toBeNull();
  });
  it("total = subtotal - desconto + taxa, nunca negativo", () => {
    expect(checkoutTotals({ subtotalCents: 6090, feeCents: 700, discountCents: 609 }).totalCents).toBe(6181);
    expect(checkoutTotals({ subtotalCents: 100, feeCents: 0, discountCents: 500 }).totalCents).toBe(0);
  });
});
