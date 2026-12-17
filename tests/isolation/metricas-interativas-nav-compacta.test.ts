import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  appDateKeyStartUtc,
  completedOrdersHref,
  financeRangeHref,
  summarizePeriod,
  type DashboardOrder,
} from "@/modules/dashboard/dashboard";
import {
  filterOrders,
  matchesOrderDateFilter,
  orderListHref,
  parseOrderDateRange,
  parseOrderListParams,
} from "@/modules/orders/list-view";
import {
  filterNavItems,
  mergeRecentNavHrefs,
  parseRecentNavHrefs,
} from "@/lib/manager/nav-groups";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

/**
 * Parte A — métricas interativas + navegação compacta:
 * 1) barra do gráfico carrega valor/pedidos/período e filtra de verdade;
 * 2) canal/custo/stats linkam para telas reais já filtradas;
 * 3) Pedidos aceita de/fim/bloco validados (e só então limita a consulta);
 * 4) folha "Mais" é lista densa com busca e recentes, sem grade grande.
 */

const NOW = new Date("2026-12-16T15:00:00Z"); // 12:00 em Sao Paulo
function order(partial: Partial<DashboardOrder>): DashboardOrder {
  return {
    id: Math.random().toString(36), short_code: "KG-X", status: "completed",
    fulfillment: "table", table_number: 1, customer_name: null,
    total_cents: 10000, delivery_fee_cents: 0,
    created_at: "2026-12-16T14:00:00Z", items: [], ...partial,
  };
}

describe("Parte A — barras com pedidos e período exato", () => {
  it("hoje: bloco de 3h conta pedidos concluídos e sabe seu intervalo", () => {
    const summary = summarizePeriod([
      order({ total_cents: 10000, created_at: "2026-12-16T14:00:00Z" }), // 11h SP
      order({ total_cents: 5000, created_at: "2026-12-16T14:30:00Z" }), // 11h SP
      order({ total_cents: 7000, created_at: "2026-12-16T17:00:00Z" }), // 14h SP
      order({ total_cents: 99999, status: "received", created_at: "2026-12-16T14:00:00Z" }),
    ], [], "today", NOW);
    const morning = summary.bars[3]; // 9h–12h
    expect(morning.revenueCents).toBe(15000);
    expect(morning.orders).toBe(2);
    expect(morning.hourBlock).toBe(3);
    expect(morning.detailLabel).toBe("Hoje, das 9h às 12h");
    expect(morning.startKey).toBe("2026-12-16");
    expect(summary.bars[4].orders).toBe(1);
    expect(summary.bars.reduce((n, b) => n + b.orders, 0)).toBe(summary.completed);
  });

  it("ano: barra do mês tem início/fim reais e mês futuro não gera filtro falso", () => {
    const summary = summarizePeriod([
      order({ total_cents: 3000, created_at: "2026-02-10T14:00:00Z" }),
    ], [], "year", NOW);
    const feb = summary.bars[1];
    expect(feb.detailLabel).toBe("fevereiro de 2026");
    expect(feb.startKey).toBe("2026-02-01");
    expect(feb.endKey).toBe("2026-02-28");
    expect(feb.orders).toBe(1);
    // Dezembro é o mês corrente: fim limitado a hoje.
    expect(summary.bars[11].endKey).toBe("2026-12-16");
  });

  it("semana: barra do dia detalha com dia da semana e data", () => {
    const summary = summarizePeriod([order({})], [], "week", NOW);
    const today = summary.bars[summary.bars.length - 1];
    expect(today.detailLabel).toBe("qua, 16/12/2026");
    expect(today.startKey).toBe("2026-12-16");
    expect(today.hourBlock).toBeNull();
  });

  it("hrefs de métrica usam só parâmetros reais das telas", () => {
    expect(financeRangeHref("2026-12-10", "2026-12-16"))
      .toBe("/manager/finance?period=custom&start=2026-12-10&end=2026-12-16");
    expect(completedOrdersHref({ startKey: "2026-12-16", endKey: "2026-12-16", hourBlock: 3 }))
      .toBe("/manager/orders?status=completed&de=2026-12-16&fim=2026-12-16&bloco=3");
    expect(completedOrdersHref({ startKey: "2026-12-10", endKey: "2026-12-16", fulfillment: "delivery" }))
      .toBe("/manager/orders?status=completed&de=2026-12-10&fim=2026-12-16&tipo=delivery");
  });

  it("meia-noite do fuso do app vira limite UTC correto", () => {
    expect(appDateKeyStartUtc("2026-12-16").toISOString()).toBe("2026-12-16T03:00:00.000Z");
  });
});

describe("Parte A — Pedidos filtra por período/bloco com validação", () => {
  it("de/fim/bloco válidos entram no filtro; inválidos caem no padrão", () => {
    const parsed = parseOrderListParams({ status: "completed", de: "2026-12-16", fim: "2026-12-16", bloco: "3" });
    expect(parsed).toMatchObject({ status: "completed", group: "fechados", dateFrom: "2026-12-16", dateTo: "2026-12-16", hourBlock: 3 });
    expect(parseOrderListParams({ de: "2026-02-31", fim: "2026-13-01" }).dateFrom).toBeUndefined();
    expect(parseOrderListParams({ de: "2026-12-16", fim: "2026-12-10" }).dateFrom).toBeUndefined();
    expect(parseOrderListParams({ de: "2020-01-01", fim: "2026-12-16" }).dateFrom).toBeUndefined(); // > 366 dias
    expect(parseOrderListParams({ bloco: "3" }).hourBlock).toBeUndefined(); // bloco sem período não filtra
    expect(parseOrderListParams({ de: "2026-12-16", bloco: "9" }).hourBlock).toBeUndefined();
    expect(parseOrderDateRange("2026-12-16")).toEqual({ dateFrom: "2026-12-16", dateTo: "2026-12-16" });
  });

  it("filtro de data/bloco usa o fuso do app, não UTC", () => {
    const filter = parseOrderListParams({ status: "completed", de: "2026-12-16", fim: "2026-12-16", bloco: "3" });
    // 14:00Z = 11:00 SP (bloco 9h–12h); 02:30Z do dia 17 = 23:30 SP do dia 16 (bloco 21h–0h).
    expect(matchesOrderDateFilter({ created_at: "2026-12-16T14:00:00Z" }, filter)).toBe(true);
    expect(matchesOrderDateFilter({ created_at: "2026-12-16T17:00:00Z" }, filter)).toBe(false); // 14h SP
    expect(matchesOrderDateFilter({ created_at: "2026-12-17T02:30:00Z" }, { ...filter, hourBlock: 7 })).toBe(true);
    expect(matchesOrderDateFilter({ created_at: "2026-12-15T14:00:00Z" }, filter)).toBe(false);
  });

  it("filterOrders e orderListHref preservam o período", () => {
    const base = { short_code: null, customer_name: null, customer_contact: null, fulfillment: "table" as const };
    const list = [
      { ...base, id: "dentro", status: "completed" as const, created_at: "2026-12-16T14:00:00Z" },
      { ...base, id: "fora", status: "completed" as const, created_at: "2026-12-10T14:00:00Z" },
    ];
    const filter = parseOrderListParams({ status: "completed", de: "2026-12-16", fim: "2026-12-16" });
    expect(filterOrders(list, filter).map((o) => o.id)).toEqual(["dentro"]);
    expect(orderListHref(filter)).toBe("/manager/orders?status=completed&de=2026-12-16&fim=2026-12-16");
    expect(orderListHref({ group: "abertos" })).toBe("/manager/orders"); // sem período, como antes
  });

  it("página de pedidos limita a consulta e mostra o período ativo", () => {
    const page = read("src/app/(manager)/manager/orders/page.tsx");
    expect(page).toContain("appDateKeyStartUtc");
    expect(page).toContain("Limpar período");
    expect(page).toContain("...dateParams");
    const service = read("src/modules/orders/service.ts");
    expect(service).toContain("RANGED_ORDERS_LIMIT");
    expect(service).toContain('.gte("created_at", range.fromIso)');
  });
});

describe("Parte A — métricas clicáveis nas telas", () => {
  it("dashboard: gráfico é botão acessível e canal/custo/cards têm destino", () => {
    const page = read("src/app/(manager)/manager/page.tsx");
    expect(page).toContain("RevenueBars");
    expect(page).not.toContain('role="img" aria-label={`Gráfico');
    expect(page).toContain("completedOrdersHref");
    expect(page).toContain("financeRangeHref");
    expect(page).toContain("Ver deliveries do período");
    const bars = read("src/modules/dashboard/components/RevenueBars.tsx");
    expect(bars).toContain("aria-pressed");
    expect(bars).toContain("Ver pedidos deste bloco");
    expect(bars).toContain("Financeiro deste bloco");
  });

  it("estatísticas: cards e cancelamentos linkam filtrados; calor é tabela", () => {
    const page = read("src/app/(manager)/manager/stats/page.tsx");
    expect(page).toContain("financeRangeHref(range.start, range.end)");
    expect(page).toContain("Ver cancelados do período");
    expect(page).toContain('id="notas-baixas"');
    expect(page).not.toContain('role="img" aria-label="Mapa de calor');
    expect(page).toContain("<caption");
  });
});

describe("Parte A — navegação móvel compacta", () => {
  const items = [
    { href: "/manager", label: "Dashboard" },
    { href: "/manager/finance", label: "Financeiro" },
    { href: "/manager/stats", label: "Estatísticas" },
    { href: "/manager/qr", label: "QR Codes" },
  ];

  it("busca sem acento/caixa; vazia devolve tudo", () => {
    expect(filterNavItems(items, "estatistica").map((i) => i.href)).toEqual(["/manager/stats"]);
    expect(filterNavItems(items, "FINAN").map((i) => i.href)).toEqual(["/manager/finance"]);
    expect(filterNavItems(items, "")).toHaveLength(items.length);
    expect(filterNavItems(items, "nada")).toEqual([]);
  });

  it("recentes: frente, sem duplicar, só do papel, com teto", () => {
    const valid = items.map((i) => i.href);
    expect(mergeRecentNavHrefs(["/manager/finance"], "/manager/stats", valid))
      .toEqual(["/manager/stats", "/manager/finance"]);
    expect(mergeRecentNavHrefs(["/manager/stats", "/manager/finance"], "/manager/stats", valid))
      .toEqual(["/manager/stats", "/manager/finance"]);
    expect(mergeRecentNavHrefs([], "/manager/notifications", valid)).toEqual([]);
    expect(parseRecentNavHrefs('["/manager/qr","/manager/qr","/lixo",42]', valid)).toEqual(["/manager/qr"]);
    expect(parseRecentNavHrefs("não-json", valid)).toEqual([]);
    expect(parseRecentNavHrefs(null, valid)).toEqual([]);
  });

  it("folha Mais é lista densa com busca/recentes, sem grade de cartões", () => {
    const nav = read("src/components/manager/ManagerNav.tsx");
    expect(nav).toContain("Buscar tela (ex.: financeiro)");
    expect(nav).toContain("Recentes");
    expect(nav).toContain("divide-y");
    expect(nav).not.toContain("grid grid-cols-2");
    // Papéis/links intactos: itens continuam vindo do servidor.
    expect(nav).toContain("groupNavItems(items)");
    expect(nav).toContain("data-orders-badge");
  });
});
