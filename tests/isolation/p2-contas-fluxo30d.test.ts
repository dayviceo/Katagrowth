import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  cashFlowProjection,
  effectiveDueDate,
  isRealized,
  summarizeFinance,
  type FinanceEntry,
} from "@/modules/finance/calc";
import { financeEntrySchema } from "@/modules/finance/service";

const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf-8");

// 2026-12-17 15:00 UTC = 12:00 em Sao Paulo.
const NOW = new Date("2026-12-17T15:00:00.000Z");
const entry = (patch: Partial<FinanceEntry>): FinanceEntry => ({
  id: "e1", kind: "expense", entry_date: "2026-12-17",
  description: "Conta", category: "insumos", amount_cents: 1000,
  due_date: "2026-12-17", paid_at: null, ...patch,
});

describe("P2 previsto x realizado (0025)", () => {
  it("paid_at null = previsto; preenchido ou legado sem campo = realizado", () => {
    expect(isRealized(entry({ paid_at: null }))).toBe(false);
    expect(isRealized(entry({ paid_at: "2026-12-17T12:00:00.000Z" }))).toBe(true);
    const legado: FinanceEntry = {
      id: "x", kind: "expense", entry_date: "2026-12-01",
      description: "Antiga", category: "aluguel", amount_cents: 500,
    };
    expect(isRealized(legado)).toBe(true);
    expect(effectiveDueDate(legado)).toBe("2026-12-01");
  });

  it("previsto NAO soma no realizado; legado soma igual a antes", () => {
    const entries: FinanceEntry[] = [
      entry({ id: "pago", kind: "expense", amount_cents: 1000, paid_at: "2026-12-17T12:00:00.000Z" }),
      entry({ id: "previsto", kind: "expense", amount_cents: 9999, paid_at: null, due_date: "2026-12-20" }),
      entry({ id: "receita-prevista", kind: "income", category: "outra_receita", amount_cents: 8888, paid_at: null }),
      { id: "legado", kind: "expense", entry_date: "2026-12-17", description: "Legado", category: "insumos", amount_cents: 500 },
    ];
    const s = summarizeFinance([], entries, "today", NOW);
    expect(s.expensesCents).toBe(1500);
    expect(s.otherIncomeCents).toBe(0);
    expect(s.resultCents).toBe(-1500);
  });

  it("schema aceita vencimento e previsto; rejeita vencimento invalido", () => {
    const base = { kind: "expense", entry_date: "2026-12-17", description: "x", category: "insumos", amount_cents: 100 };
    expect(financeEntrySchema.safeParse({ ...base, due_date: "2026-12-25", paid_at: null }).success).toBe(true);
    expect(financeEntrySchema.safeParse({ ...base, due_date: "25/12/2026" }).success).toBe(false);
    expect(financeEntrySchema.safeParse({ ...base, paid_at: "ontem" }).success).toBe(false);
    expect(financeEntrySchema.safeParse(base).success).toBe(true);
  });
});

describe("P2 fluxo projetado 30 dias", () => {
  it("agrupa por vencimento, marca vencido e projeta o saldo", () => {
    const entries: FinanceEntry[] = [
      entry({ id: "vencida", description: "Aluguel", category: "aluguel", amount_cents: 3000, due_date: "2026-12-10" }),
      entry({ id: "receber", kind: "income", category: "venda_avulsa", description: "Encomenda", amount_cents: 5000, due_date: "2026-12-20" }),
      entry({ id: "pagar", description: "Insumos", amount_cents: 1200, due_date: "2026-12-20" }),
      entry({ id: "longe", description: "Fora da janela", amount_cents: 7777, due_date: "2027-02-01" }),
      entry({ id: "pago", description: "Ja pago, fora do fluxo", amount_cents: 4000, due_date: "2026-12-18", paid_at: "2026-12-17T12:00:00.000Z" }),
    ];
    const f = cashFlowProjection(entries, NOW, 10000);
    expect(f.today).toBe("2026-12-17");
    expect(f.horizon).toBe("2027-01-16");
    expect(f.forecastIncomeCents).toBe(5000);
    expect(f.forecastExpenseCents).toBe(4200);
    expect(f.forecastNetCents).toBe(800);
    expect(f.overdueExpenseCents).toBe(3000);
    expect(f.overdueIncomeCents).toBe(0);
    expect(f.projectedEndBalanceCents).toBe(10800);
    expect(f.items.map((i) => i.id)).toEqual(["vencida", "pagar", "receber"]);
    expect(f.items[0]).toMatchObject({ overdue: true, projectedBalanceCents: 7000 });
    expect(f.items[2]).toMatchObject({ overdue: false, projectedBalanceCents: 10800 });
    expect(f.byDay).toEqual([
      { date: "2026-12-10", incomeCents: 0, expenseCents: 3000, netCents: -3000, projectedBalanceCents: 7000 },
      { date: "2026-12-20", incomeCents: 5000, expenseCents: 1200, netCents: 3800, projectedBalanceCents: 10800 },
    ]);
  });

  it("sem previstos: totais zerados e saldo projetado = realizado atual", () => {
    const f = cashFlowProjection([], NOW, 2500);
    expect(f.items).toEqual([]);
    expect(f.forecastNetCents).toBe(0);
    expect(f.projectedEndBalanceCents).toBe(2500);
  });

  it("sem due_date, vencimento cai na data do lancamento", () => {
    const f = cashFlowProjection(
      [entry({ id: "s", due_date: undefined, entry_date: "2026-12-25", amount_cents: 100 })],
      NOW, 0,
    );
    expect(f.items[0].dueDate).toBe("2026-12-25");
  });
});

describe("P2 migration 0025 e tela (estatico)", () => {
  const sql = read("supabase/migrations/0025_contas_fluxo30d.sql");
  it("colunas, backfill honesto, indice por tenant+vencimento, sem anon", () => {
    expect(sql).toContain("add column due_date date");
    expect(sql).toContain("update public.finance_entries set due_date = entry_date");
    expect(sql).toContain("add column paid_at timestamptz");
    expect(sql).toContain("(entry_date::timestamp + interval '12 hours')");
    expect(sql).toContain("finance_entries_tenant_due_active_idx");
    expect(sql).toContain("(tenant_id, due_date, id)");
    expect(sql).toContain("to authenticated");
    expect(sql).toContain("to service_role");
    expect(sql).not.toMatch(/grant[^;]*to anon/);
  });
  it("reaplicar nao vira previsto legitimo em realizado (backfill so na criacao)", () => {
    expect(sql).toContain("if not exists (");
    expect(sql).toContain("column_name = 'paid_at'");
  });
  it("tela declara a definicao, o selo Vencido e o checkbox de realizado", () => {
    const page = read("src/app/(manager)/manager/finance/page.tsx");
    expect(page).toContain("Fluxo dos próximos 30 dias");
    expect(page).toContain("Saldo projetado = saldo realizado atual");
    expect(page).toContain("Vencido");
    expect(page).toContain("Já foi pago/recebido");
    expect(page).toContain('name="due_date"');
    expect(page).toContain("cashFlowProjection");
  });
  it("servico le pendentes por vencimento e saldo realizado sem previsto", () => {
    const svc = read("src/modules/finance/service.ts");
    expect(svc).toContain('.is("paid_at", null)');
    expect(svc).toContain(".lte(\"due_date\", untilDue)");
    expect(svc).toContain('.not("paid_at", "is", null)');
    expect(svc).toContain('eq("status", "completed")');
  });
});
