import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  parseCustomRange,
  periodRange,
  summarizeFinance,
  type FinanceEntry,
  type FinanceOrder,
} from "@/modules/finance/calc";
import { CSV_BOM, centsToCsv, entriesCsv, ordersCsv } from "@/modules/finance/export";
import { fetchAllPages } from "@/lib/supabase/paginate";

const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf-8");
// 2026-12-17 12:00 em São Paulo.
const NOW = new Date("2026-12-17T15:00:00Z");

function order(partial: Partial<FinanceOrder>): FinanceOrder {
  return {
    id: Math.random().toString(36),
    short_code: "KG-TEST",
    status: "completed",
    fulfillment: "table",
    total_cents: 1000,
    payment_method: "pix",
    created_at: "2026-12-17T14:00:00Z",
    items: [{ product_name: "X-Burger; especial", quantity: 2, unit_price_cents: 500, addons: [] }],
    ...partial,
  };
}

describe("P0 - paginação exaustiva sem teto", () => {
  it("busca todas as páginas até esgotar (2.500 linhas, página 1.000)", async () => {
    const total = 2500;
    const rows = await fetchAllPages<number>(async (from, to) => ({
      data: Array.from({ length: Math.max(0, Math.min(to + 1, total) - from) }, (_, i) => from + i),
      error: null,
    }));
    expect(rows).toHaveLength(total);
    expect(rows[total - 1]).toBe(total - 1);
  });

  it("erro no meio lança — nunca devolve soma parcial como total", async () => {
    let calls = 0;
    await expect(
      fetchAllPages<number>(async () => {
        calls += 1;
        return calls === 1
          ? { data: Array.from({ length: 1000 }, (_, i) => i), error: null }
          : { data: null, error: { message: "falha simulada" } };
      }),
    ).rejects.toThrow("falha simulada");
  });

  it("serviços não têm mais teto silencioso (40 dias/2000/1000/5000)", () => {
    const finance = read("src/modules/finance/service.ts");
    const dashboard = read("src/modules/dashboard/service.ts");
    expect(finance).not.toContain(".limit(2000)");
    expect(finance).not.toContain(".limit(1000)");
    expect(finance).not.toContain("40 * 24");
    expect(dashboard).not.toContain("TODAY_ORDERS_LIMIT");
    expect(dashboard).not.toContain(".limit(5000)");
    expect(finance).toContain("fetchAllPages");
    expect(dashboard).toContain("fetchAllPages");
  });
});

describe("P0 - fechamento de caixa por forma de pagamento", () => {
  it("quebra Pix/dinheiro/cartão/não informado e total confere com a receita", () => {
    const s = summarizeFinance(
      [
        order({ payment_method: "pix", total_cents: 3000 }),
        order({ payment_method: "cash", total_cents: 2000 }),
        order({ payment_method: "card", total_cents: 1500 }),
        order({ payment_method: null, total_cents: 500 }),
        order({ payment_method: "pix", total_cents: 9999, status: "cancelled" }),
      ],
      [],
      "today",
      NOW,
    );
    const byMethod = Object.fromEntries(s.revenueByPayment.map((p) => [p.method, p.totalCents]));
    expect(byMethod).toEqual({ pix: 3000, cash: 2000, card: 1500, unknown: 500 });
    expect(s.revenueByPayment.reduce((n, p) => n + p.totalCents, 0)).toBe(s.orderRevenueCents);
    expect(s.dailyPayment).toHaveLength(1);
    expect(s.dailyPayment[0].totalCents).toBe(s.orderRevenueCents);
  });

  it("período ano e personalizado somam o intervalo inteiro", () => {
    expect(periodRange("year", NOW)).toEqual({ start: "2026-01-01", end: "2026-12-17" });
    const custom = parseCustomRange("2026-01-05", "2026-03-10");
    expect(custom).toEqual({ start: "2026-01-05", end: "2026-03-10" });
    expect(parseCustomRange("2026-03-10", "2026-01-05")).toBeNull();
    expect(parseCustomRange("2026-02-31", "2026-03-01")).toBeNull();
    const s = summarizeFinance(
      [
        order({ created_at: "2026-02-01T15:00:00Z", total_cents: 700 }),
        order({ created_at: "2026-06-01T15:00:00Z", total_cents: 900 }),
      ],
      [],
      "custom",
      NOW,
      custom,
    );
    expect(s.orderRevenueCents).toBe(700);
  });
});

describe("P0 - exportação CSV pt-BR", () => {
  it("pedidos: BOM, separador ;, vírgula decimal, escape de ; no item", () => {
    const csv = ordersCsv([order({ total_cents: 2590 })]);
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    expect(csv).toContain("Código;Data;Status;Tipo;Forma de pagamento;Itens;Cupom;Desconto (R$);Total (R$)");
    expect(csv).toContain("KG-TEST;17/12/2026;Concluído / entregue;Mesa (presencial);Pix;");
    expect(csv).toContain('"2x X-Burger; especial"');
    expect(csv).toContain(";;0,00;25,90");
  });

  it("lançamentos: despesa negativa, categoria com rótulo", () => {
    const entries: FinanceEntry[] = [
      { id: "1", kind: "expense", entry_date: "2026-12-10", description: "Insumos", category: "insumos", amount_cents: 12345 },
      { id: "2", kind: "income", entry_date: "2026-12-11", description: "Venda avulsa", category: "venda_avulsa", amount_cents: 5000 },
    ];
    const csv = entriesCsv(entries);
    expect(csv).toContain("10/12/2026;Despesa;Insumos;Insumos;-123,45");
    expect(csv).toContain("11/12/2026;Outra receita;Venda avulsa;Venda avulsa;50,00");
    expect(centsToCsv(-5)).toBe("-0,05");
  });

  it("rota de exportação exige sessão e tenant vem da sessão", () => {
    const route = read("src/app/(manager)/manager/finance/export/route.ts");
    expect(route).toContain("requireManager()");
    expect(route).toContain("manager.tenantId");
    expect(route).not.toContain('searchParams.get("tenant');
  });

  it("migration 0023 é idempotente e não expõe nada para anon", () => {
    const mig = read("supabase/migrations/0023_p0_numeros_confiaveis.sql");
    expect(mig).toContain("create index if not exists");
    expect(mig).not.toContain("to anon");
    expect(mig).not.toContain("create table");
  });
});
