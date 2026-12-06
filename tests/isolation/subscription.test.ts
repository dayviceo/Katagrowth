import { describe, expect, it } from "vitest";
import { canTransition, FREE_TRIAL_DAYS, GRACE_DAYS, isTenantSuspendedForPublic, TOLERANCE_DAYS } from "@/lib/plans/subscription";

describe("assinatura (D3 + Apendice A)", () => {
  it("D3: sem trial, 5 dias de tolerancia + 10 de grace", () => {
    expect(FREE_TRIAL_DAYS).toBe(0);
    expect(TOLERANCE_DAYS).toBe(5);
    expect(GRACE_DAYS).toBe(10);
  });
  it("webhook de pago ativa; retorno de checkout nao existe aqui", () => {
    expect(canTransition("PENDING_PAYMENT", "ACTIVE")).toBe(true);
    expect(canTransition("PAYMENT_OVERDUE", "GRACE_PERIOD")).toBe(true);
    expect(canTransition("GRACE_PERIOD", "SUSPENDED")).toBe(true);
    expect(canTransition("SUSPENDED", "ACTIVE")).toBe(true);
  });
  it("transicoes invalidas sao recusadas", () => {
    expect(canTransition("CANCELLED", "ACTIVE")).toBe(false);
    expect(canTransition("EXPIRED", "ACTIVE")).toBe(false);
    expect(canTransition("ACTIVE", "SUSPENDED")).toBe(false);
  });
  it("suspenso/expirado tira o menu do ar", () => {
    expect(isTenantSuspendedForPublic("SUSPENDED")).toBe(true);
    expect(isTenantSuspendedForPublic("EXPIRED")).toBe(true);
    expect(isTenantSuspendedForPublic("ACTIVE")).toBe(false);
  });
});
