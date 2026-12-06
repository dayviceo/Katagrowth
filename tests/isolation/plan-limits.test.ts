import { describe, expect, it } from "vitest";
import { isWithinLimit, PROPOSED_LIMITS } from "@/lib/plans/limits";

describe("limites de plano (D2 - propostos, a validar)", () => {
  it("precos decididos estao no seed, nao aqui - limites sao dados", () => {
    expect(PROPOSED_LIMITS.start.max_products).toBe(30);
    expect(PROPOSED_LIMITS.grow.max_products).toBe(100);
    expect(PROPOSED_LIMITS.pro.max_products).toBe(500);
  });
  it("Pro e o unico com pedidos (FOOD ORDER) nesta proposta", () => {
    expect(PROPOSED_LIMITS.start.features.orders).toBe(false);
    expect(PROPOSED_LIMITS.grow.features.orders).toBe(false);
    expect(PROPOSED_LIMITS.pro.features.orders).toBe(true);
  });
  it("bloqueia criacao no limite", () => {
    expect(isWithinLimit(29, 30)).toBe(true);
    expect(isWithinLimit(30, 30)).toBe(false);
  });
});
