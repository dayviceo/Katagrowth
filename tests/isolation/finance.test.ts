import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  goalProgressPercent,
  periodRange,
  spDateKey,
  summarizeFinance,
  type FinanceEntry,
  type FinanceOrder,
} from "@/modules/finance/calc";
import { financeEntrySchema } from "@/modules/finance/service";
import { addonGroupSchema } from "@/modules/catalog/schemas";

const root = path.resolve(__dirname, "../..");
const mig0018 = readFileSync(path.join(root, "supabase/migrations/0018_grants_financeiro.sql"), "utf-8");

// 2026-12-15 20:54 em Sao Paulo = 23:54 UTC.
const NOW = new Date("2026-12-15T23:54:00Z");

function order(partial: Partial<FinanceOrder>): FinanceOrder {
  return {
    id: Math.random().toString(36),
    status: "completed",
    fulfillment: "table",
    total_cents: 2590,
    created_at: "2026-12-15T23:35:00Z",
    items: [{ product_name: "X-Burger Teste", quantity: 1, unit_price_cents: 2590, addons: [] }],
    ...partial,
  };
}

describe("Financeiro - calculo puro", () => {
  it("receita so de pedidos concluidos; ticket medio e status", () => {
    const s = summarizeFinance(
      [
        order({}),
        order({ total_cents: 1000, fulfillment: "delivery" }),
        order({ status: "received", total_cents: 9999 }),
        order({ status: "cancelled", total_cents: 9999 }),
      ],
      [],
      "today",
      NOW,
    );
    expect(s.orderRevenueCents).toBe(3590);
    expect(s.completedOrders).toBe(2);
    expect(s.ticketMedioCents).toBe(1795);
    expect(s.ordersByStatus.received).toBe(1);
    expect(s.ordersByStatus.cancelled).toBe(1);
    expect(s.revenueByFulfillment.table).toBe(2590);
    expect(s.revenueByFulfillment.delivery).toBe(1000);
  });

  it("resultado, margem e despesas por categoria", () => {
    const entries: FinanceEntry[] = [
      { id: "1", kind: "expense", entry_date: "2026-12-15", description: "Insumos", category: "insumos", amount_cents: 1000 },
      { id: "2", kind: "expense", entry_date: "2026-12-14", description: "Aluguel", category: "aluguel", amount_cents: 500 },
      { id: "3", kind: "income", entry_date: "2026-12-15", description: "Avulsa", category: "venda_avulsa", amount_cents: 410 },
    ];
    const s = summarizeFinance([order({})], entries, "month", NOW);
    expect(s.totalRevenueCents).toBe(3000);
    expect(s.expensesCents).toBe(1500);
    expect(s.resultCents).toBe(1500);
    expect(s.marginPercent).toBe(50);
    expect(s.expensesByCategory[0]).toEqual({ category: "insumos", totalCents: 1000 });
    // Hoje exclui a despesa de ontem.
    const hoje = summarizeFinance([order({})], entries, "today", NOW);
    expect(hoje.expensesCents).toBe(1000);
  });

  it("produtos mais vendidos somam adicionais e quantidade", () => {
    const s = summarizeFinance(
      [order({
        total_cents: 6180,
        items: [{ product_name: "X-Burger", quantity: 2, unit_price_cents: 2590, addons: [{ price_cents: 500 }] }],
      })],
      [],
      "today",
      NOW,
    );
    expect(s.topProducts[0]).toEqual({ name: "X-Burger", quantity: 2, revenueCents: 6180 });
  });

  it("periodos e fuso de Sao Paulo", () => {
    expect(spDateKey(NOW)).toBe("2026-12-15");
    expect(periodRange("7d", NOW)).toEqual({ start: "2026-12-09", end: "2026-12-15" });
    expect(periodRange("month", NOW)).toEqual({ start: "2026-12-01", end: "2026-12-15" });
    // 01:30 UTC ainda e dia anterior em Sao Paulo.
    expect(spDateKey(new Date("2026-12-16T01:30:00Z"))).toBe("2026-12-15");
  });

  it("meta mensal: progresso limitado a 100", () => {
    expect(goalProgressPercent(5000, 10000)).toBe(50);
    expect(goalProgressPercent(20000, 10000)).toBe(100);
    expect(goalProgressPercent(5000, null)).toBeNull();
  });

  it("lancamento valida categoria x tipo e valor positivo", () => {
    expect(financeEntrySchema.safeParse({
      kind: "expense", entry_date: "2026-12-15", description: "x", category: "insumos", amount_cents: 100,
    }).success).toBe(true);
    expect(financeEntrySchema.safeParse({
      kind: "expense", entry_date: "2026-12-15", description: "x", category: "venda_avulsa", amount_cents: 100,
    }).success).toBe(false);
    expect(financeEntrySchema.safeParse({
      kind: "income", entry_date: "2026-12-15", description: "x", category: "outra_receita", amount_cents: 0,
    }).success).toBe(false);
  });
});

describe("Adicionais - validacao compreensivel", () => {
  const tenant = "00000000-0000-4000-8000-000000000001";
  it("minimo maior que maximo e recusado com mensagem clara", () => {
    const r = addonGroupSchema.safeParse({
      tenant_id: tenant, name: "Combos", is_required: false, min_choices: 2, max_choices: 1,
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toContain("minimo de escolhas nao pode ser maior que o maximo");
  });
  it("grupo valido passa (opcional 0..3 e obrigatorio 1..1)", () => {
    expect(addonGroupSchema.safeParse({
      tenant_id: tenant, name: "Adicionais do lanche", is_required: false, min_choices: 0, max_choices: 3,
    }).success).toBe(true);
    expect(addonGroupSchema.safeParse({
      tenant_id: tenant, name: "Ponto da carne", is_required: true, min_choices: 1, max_choices: 1,
    }).success).toBe(true);
  });
});

describe("Migration 0018 - grants auditados + financeiro", () => {
  it("grants authenticated que faltavam", () => {
    for (const t of ["product_addon_groups", "domain_events", "billing_events", "leads", "studio_assets"]) {
      expect(mig0018).toContain(`grant select, insert, update, delete on public.${t} to authenticated;`);
    }
  });
  it("financeiro com tenant, RLS forcado, policies e grants", () => {
    for (const t of ["finance_entries", "finance_settings"]) {
      expect(mig0018).toContain(`create table if not exists public.${t}`);
      expect(mig0018).toContain(`alter table public.${t} force row level security;`);
      expect(mig0018).toContain(`grant select, insert, update, delete on public.${t} to authenticated;`);
    }
    expect(mig0018).toContain("tenant_id uuid not null references public.tenants");
  });
  it("som persistente por tenant no componente de pedidos", () => {
    const comp = readFileSync(
      path.join(root, "src/modules/orders/components/OrdersAutoRefresh.tsx"), "utf-8",
    );
    expect(comp).toContain("localStorage");
    expect(comp).toContain("katagrowth:orders-sound:");
    expect(comp).toContain("toque ou clique uma vez");
  });
});
