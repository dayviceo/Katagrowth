import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dishMargin, summarizeCmv } from "@/modules/finance/margin";
import { deltaPercent, previousRange, summarizeStats, type StatsOrder } from "@/modules/stats/calc";

describe("P1 margem por prato", () => {
  it("sem custo cadastrado, margem nao existe (nunca inventada)", () => {
    expect(dishMargin(2500, null, 20)).toBeNull();
    expect(dishMargin(2500, undefined, 20)).toBeNull();
  });
  it("margem ok, baixa pelo limiar configuravel e negativa", () => {
    expect(dishMargin(2500, 1000, 20)).toMatchObject({ marginCents: 1500, marginPercent: 60, state: "ok" });
    expect(dishMargin(2500, 2200, 20)?.state).toBe("low");
    expect(dishMargin(2500, 2200, 10)?.state).toBe("ok");
    expect(dishMargin(2500, 3000, 20)).toMatchObject({ marginCents: -500, state: "negative" });
  });
});

describe("P1 CMV com cobertura honesta", () => {
  const orders = [
    { status: "completed", items: [
      { product_id: "a", quantity: 2, unit_price_cents: 2500, addons: [{ price_cents: 300 }] },
      { product_id: "b", quantity: 1, unit_price_cents: 1000, addons: [] },
    ]},
    { status: "cancelled", items: [{ product_id: "a", quantity: 9, unit_price_cents: 2500, addons: [] }] },
  ];
  it("so concluidos, so custo conhecido, cobertura explicita", () => {
    const cmv = summarizeCmv(orders, new Map([["a", 1120], ["b", null]]));
    expect(cmv.knownCostCents).toBe(2240);
    expect(cmv.coveredRevenueCents).toBe(5600);
    expect(cmv.itemsRevenueCents).toBe(6600);
    expect(cmv.cmvPercent).toBe(40);
    expect(cmv.coveragePercent).toBe(84.8);
  });
  it("sem custo nenhum, CMV null", () => {
    const cmv = summarizeCmv(orders, new Map());
    expect(cmv.cmvPercent).toBeNull();
    expect(cmv.coveragePercent).toBe(0);
  });
});

const order = (patch: Partial<StatsOrder>): StatsOrder => ({
  id: "o1", status: "completed", fulfillment: "table", total_cents: 5000,
  table_id: "t1", rating: null, rating_comment: null, rated_at: null,
  cancel_reason: null, cancelled_by: null,
  created_at: "2026-12-17T15:00:00.000Z", ...patch,
});

describe("P1 estatisticas inteligente", () => {
  it("vazio honesto: tudo null/zero, nada inventado", () => {
    const s = summarizeStats([], []);
    expect(s.orders).toBe(0);
    expect(s.peak).toBeNull();
    expect(s.prepMinutesAvg).toBeNull();
    expect(s.ratingAvg).toBeNull();
    expect(s.cancelPercent).toBeNull();
  });
  it("pico, tempos, cancelamento, nota baixa e giro de mesa", () => {
    const orders = [
      order({ id: "o1", rating: 5 }),
      order({ id: "o2", rating: 1, rating_comment: "Frio", rated_at: "2026-12-17T16:00:00.000Z" }),
      order({ id: "o3", status: "cancelled", cancel_reason: "Demora", cancelled_by: "customer" }),
      order({ id: "o4", fulfillment: "delivery", table_id: null }),
    ];
    const events = [
      { order_id: "o1", to_status: "preparing", created_at: "2026-12-17T15:05:00.000Z" },
      { order_id: "o1", to_status: "ready", created_at: "2026-12-17T15:25:00.000Z" },
      { order_id: "o4", to_status: "ready", created_at: "2026-12-17T15:30:00.000Z" },
      { order_id: "o4", to_status: "completed", created_at: "2026-12-17T16:00:00.000Z" },
    ];
    const s = summarizeStats(orders, events);
    expect(s.peak).toMatchObject({ hour: 12, orders: 4 }); // 15Z = 12h SP
    expect(s.prepMinutesAvg).toBe(25); // o1 20min + o4 30min (criado->pronto)
    expect(s.deliveryMinutesAvg).toBe(30);
    expect(s.cancelled).toBe(1);
    expect(s.cancelPercent).toBe(25);
    expect(s.cancelReasons).toEqual([{ reason: "Demora", count: 1 }]);
    expect(s.ratingAvg).toBe(3);
    expect(s.lowRatings).toHaveLength(1);
    expect(s.tableTurns).toBe(2);
  });
  it("periodo anterior tem a mesma duracao e delta sem base e null", () => {
    const now = new Date("2026-12-17T15:00:00.000Z");
    expect(previousRange("7d", now)).toEqual({ start: "2026-12-04", end: "2026-12-10" });
    expect(deltaPercent(150, 100)).toBe(50);
    expect(deltaPercent(150, 0)).toBeNull();
  });
});

describe("P1 migration 0024 (estatico)", () => {
  const sql = readFileSync("supabase/migrations/0024_p1_custo_margem.sql", "utf8");
  it("cost_cents nullable com check, limiar configuravel, sem anon", () => {
    expect(sql).toContain("add column if not exists cost_cents");
    expect(sql).toContain("low_margin_threshold_percent");
    expect(sql).not.toMatch(/grant[^;]*to anon/);
    expect(sql).toContain("to authenticated");
    expect(sql).toContain("to service_role");
  });
});
