import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  derivePendencies,
  nextStepLabel,
  productsWithoutPhoto,
  startOfAppDayUtc,
  summarizeDay,
  unlinkedAddonGroups,
  type DashboardOrder,
} from "@/modules/dashboard/dashboard";
import {
  dailyChartBars,
  goalContext,
  periodRangeLabel,
  summarizeFinance,
  type FinanceEntry,
  type FinanceOrder,
} from "@/modules/finance/calc";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf-8");

// 2026-12-16 09:26 em Sao Paulo = 12:26 UTC.
const NOW = new Date("2026-12-16T12:26:00Z");

function order(partial: Partial<DashboardOrder>): DashboardOrder {
  return {
    id: Math.random().toString(36),
    short_code: "KG-TEST",
    status: "completed",
    fulfillment: "table",
    table_number: 1,
    customer_name: null,
    total_cents: 2590,
    created_at: "2026-12-16T11:00:00Z", // 08:00 em SP, hoje
    items: [
      { product_name: "X-Burger", quantity: 1, unit_price_cents: 2590, addons: [] },
    ],
    ...partial,
  };
}

describe("Dashboard do dia - receita e ticket so de concluidos", () => {
  it("aberto e cancelado de hoje nao viram receita", () => {
    const day = summarizeDay(
      [
        order({ total_cents: 2590 }),
        order({ total_cents: 1000, fulfillment: "delivery" }),
        order({ status: "received", total_cents: 9999 }),
        order({ status: "preparing", total_cents: 8888 }),
        order({ status: "cancelled", total_cents: 7777 }),
      ],
      NOW,
    );
    expect(day.todayKey).toBe("2026-12-16");
    expect(day.ordersToday).toBe(5);
    expect(day.completedToday).toBe(2);
    expect(day.cancelledToday).toBe(1);
    expect(day.revenueCents).toBe(3590);
    expect(day.ticketMedioCents).toBe(1795);
    expect(day.isEmptyDay).toBe(false);
    // Abertos de agora: received + preparing, mais antigo primeiro.
    expect(day.openOrders.map((o) => o.status)).toEqual(["received", "preparing"]);
  });

  it("mais vendidos de hoje so contam concluidos, com adicionais", () => {
    const day = summarizeDay(
      [
        order({
          total_cents: 6180,
          items: [
            {
              product_name: "X-Burger",
              quantity: 2,
              unit_price_cents: 2590,
              addons: [{ price_cents: 500 }],
            },
          ],
        }),
        order({
          status: "received",
          items: [
            { product_name: "Pizza", quantity: 9, unit_price_cents: 5000, addons: [] },
          ],
        }),
      ],
      NOW,
    );
    expect(day.topProducts).toEqual([{ name: "X-Burger", quantity: 2, revenueCents: 6180 }]);
  });

  it("proximo passo por status e tipo de pedido", () => {
    expect(nextStepLabel({ status: "received", fulfillment: "delivery" })).toBe(
      "Aceitar o pedido",
    );
    expect(nextStepLabel({ status: "accepted", fulfillment: "table" })).toBe(
      "Começar o preparo",
    );
    expect(nextStepLabel({ status: "preparing", fulfillment: "pickup" })).toBe(
      "Marcar pronto quando sair",
    );
    expect(nextStepLabel({ status: "ready", fulfillment: "table" })).toBe("Levar para a mesa");
    expect(nextStepLabel({ status: "ready", fulfillment: "delivery" })).toBe(
      "Sair para entrega",
    );
    expect(nextStepLabel({ status: "ready", fulfillment: "pickup" })).toBe(
      "Entregar no balcão",
    );
  });
});

describe("Dashboard do dia - fuso America/Sao_Paulo", () => {
  it("pedido 02:00 UTC ainda e dia anterior em SP: fora de hoje, aberto continua aberto", () => {
    const day = summarizeDay(
      [
        // 02:00 UTC de 16/12 = 23:00 de 15/12 em SP.
        order({ status: "completed", total_cents: 5000, created_at: "2026-12-16T02:00:00Z" }),
        order({ status: "received", total_cents: 3000, created_at: "2026-12-16T02:00:00Z" }),
        // 03:00 UTC de 16/12 = 00:00 de 16/12 em SP: ja e hoje.
        order({ status: "completed", total_cents: 2000, created_at: "2026-12-16T03:00:00Z" }),
      ],
      NOW,
    );
    expect(day.ordersToday).toBe(1);
    expect(day.revenueCents).toBe(2000);
    expect(day.openOrders).toHaveLength(1);
    expect(day.openOrders[0].created_at).toBe("2026-12-16T02:00:00Z");
  });

  it("meia-noite do dia no fuso do app, em UTC", () => {
    expect(startOfAppDayUtc(NOW).toISOString()).toBe("2026-12-16T03:00:00.000Z");
    // 02:00 UTC ainda e 15/12 em SP: o dia comecou 15/12 03:00 UTC.
    expect(startOfAppDayUtc(new Date("2026-12-16T02:00:00Z")).toISOString()).toBe(
      "2026-12-15T03:00:00.000Z",
    );
  });

  it("estado vazio honesto: nenhum pedido hoje", () => {
    const day = summarizeDay([], NOW);
    expect(day.isEmptyDay).toBe(true);
    expect(day.ordersToday).toBe(0);
    expect(day.revenueCents).toBe(0);
    expect(day.ticketMedioCents).toBe(0);
    expect(day.openOrders).toEqual([]);
    expect(day.topProducts).toEqual([]);
  });
});

describe("Dashboard do dia - pendencias derivadas de fatos reais", () => {
  it("deriva as quatro pendencias, cardapio pausado primeiro, com link direto", () => {
    const pendencies = derivePendencies({
      acceptingOrders: false,
      pendingInvites: [{ display_name: "Ana", invited_email: "ana@exemplo.com" }],
      productsWithoutPhoto: [
        { id: "p1", name: "X-Burger" },
        { id: "p2", name: "Suco" },
      ],
      unlinkedAddonGroups: [{ id: "g1", name: "Extras do lanche" }],
    });
    expect(pendencies.map((p) => p.kind)).toEqual([
      "not-accepting-orders",
      "pending-invites",
      "products-without-photo",
      "unlinked-addon-groups",
    ]);
    expect(pendencies[0].href).toBe("/manager/settings");
    expect(pendencies[1].href).toBe("/manager/team");
    expect(pendencies[1].detail).toContain("Ana");
    expect(pendencies[2].href).toBe("/manager/catalog/products/p1");
    expect(pendencies[2].title).toBe("2 produtos sem foto");
    expect(pendencies[3].href).toBe("/manager/addons");
  });

  it("sem fato confirmado nao inventa pendencia (null = desconhecido)", () => {
    expect(
      derivePendencies({
        acceptingOrders: null,
        pendingInvites: null,
        productsWithoutPhoto: null,
        unlinkedAddonGroups: null,
      }),
    ).toEqual([]);
    expect(
      derivePendencies({
        acceptingOrders: true,
        pendingInvites: [],
        productsWithoutPhoto: [],
        unlinkedAddonGroups: [],
      }),
    ).toEqual([]);
  });

  it("produto sem foto e grupo nao vinculado a partir das listas cruas", () => {
    expect(
      productsWithoutPhoto(
        [
          { id: "p1", name: "Com foto" },
          { id: "p2", name: "Sem foto" },
        ],
        ["p1"],
      ),
    ).toEqual([{ id: "p2", name: "Sem foto" }]);
    expect(
      unlinkedAddonGroups(
        [
          { id: "g1", name: "Vinculado" },
          { id: "g2", name: "Solto" },
        ],
        ["g1"],
      ),
    ).toEqual([{ id: "g2", name: "Solto" }]);
  });

  it("pagina do dashboard: sem card de promessa, estado vazio com atalhos", () => {
    const page = read("src/app/(manager)/manager/page.tsx");
    expect(page).not.toContain("Em breve");
    expect(page).toContain("Nenhum pedido hoje ainda");
    expect(page).toContain('href="/manager/qr"');
    expect(page).toContain('href="/manager/catalog"');
    expect(page).toContain('href="/manager/team"');
    expect(page).toContain("Faturamento");
    expect(page).toContain("Pendências");
  });
});

function financeOrder(partial: Partial<FinanceOrder>): FinanceOrder {
  return {
    id: Math.random().toString(36),
    status: "completed",
    fulfillment: "table",
    total_cents: 10000,
    created_at: "2026-12-16T11:00:00Z",
    items: [{ product_name: "X-Burger", quantity: 1, unit_price_cents: 10000, addons: [] }],
    ...partial,
  };
}

describe("Financeiro honesto - margem sem despesa lancada", () => {
  it("receita sem nenhuma despesa: margem null, nunca 100%", () => {
    const s = summarizeFinance([financeOrder({})], [], "today", NOW);
    expect(s.totalRevenueCents).toBe(10000);
    expect(s.expensesCents).toBe(0);
    expect(s.expenseEntriesCount).toBe(0);
    expect(s.marginPercent).toBeNull();
    expect(s.marginState).toBe("no-expenses");
  });

  it("com despesa lancada a margem volta a ser calculada", () => {
    const entries: FinanceEntry[] = [
      {
        id: "1",
        kind: "expense",
        entry_date: "2026-12-16",
        description: "Insumos",
        category: "insumos",
        amount_cents: 4000,
      },
    ];
    const s = summarizeFinance([financeOrder({})], entries, "today", NOW);
    expect(s.marginPercent).toBe(60);
    expect(s.marginState).toBe("ok");
    expect(s.expenseEntriesCount).toBe(1);
  });

  it("sem receita: margem nao existe", () => {
    const s = summarizeFinance([], [], "today", NOW);
    expect(s.marginPercent).toBeNull();
    expect(s.marginState).toBe("no-revenue");
  });

  it("pagina avisa sem despesas lancadas em vez de mostrar 100%", () => {
    const page = read("src/app/(manager)/manager/finance/page.tsx");
    expect(page).toContain("sem despesas lançadas no período");
    expect(page).toContain("margem não calculada");
  });
});

describe("Financeiro honesto - meta com contexto", () => {
  it("quanto falta e quanto por dia restante, contando hoje", () => {
    // 16/12: restam 16 dias (16..31). Faltam R$ 16.000 -> R$ 1.000/dia.
    const ctx = goalContext(400000, 2000000, NOW);
    expect(ctx).toEqual({
      remainingCents: 1600000,
      exceededCents: 0,
      reached: false,
      daysRemaining: 16,
      perDayCents: 100000,
    });
  });

  it("ultimo dia do mes: tudo precisa entrar hoje; teto no valor por dia", () => {
    const lastDay = new Date("2026-12-31T15:00:00Z"); // 12:00 em SP
    const ctx = goalContext(9999, 10000, lastDay);
    expect(ctx?.daysRemaining).toBe(1);
    expect(ctx?.perDayCents).toBe(1);
  });

  it("meta batida mostra quanto passou; sem meta nao inventa contexto", () => {
    const ctx = goalContext(2100000, 2000000, NOW);
    expect(ctx?.reached).toBe(true);
    expect(ctx?.remainingCents).toBe(0);
    expect(ctx?.exceededCents).toBe(100000);
    expect(ctx?.perDayCents).toBe(0);
    expect(goalContext(1000, null, NOW)).toBeNull();
    expect(goalContext(1000, 0, NOW)).toBeNull();
  });

  it("pagina mostra faltam + por dia para bater a meta", () => {
    const page = read("src/app/(manager)/manager/finance/page.tsx");
    expect(page).toContain("para bater a meta");
    expect(page).toContain("goalCtx.perDayCents");
    expect(page).toContain("Meta do mês batida");
  });
});

describe("Financeiro honesto - periodo claro e grafico com valores", () => {
  it("rotulo do periodo com datas reais no fuso do app", () => {
    expect(periodRangeLabel("today", NOW)).toBe("Hoje, 16/12/2026");
    expect(periodRangeLabel("7d", NOW)).toBe(
      "De 10/12 a 16/12/2026 (últimos 7 dias, contando hoje)",
    );
    expect(periodRangeLabel("month", NOW)).toBe(
      "De 01/12 a 16/12/2026 (mês atual, até hoje)",
    );
  });

  it("barras carregam dia rotulado, valor, hoje e maior dia", () => {
    const bars = dailyChartBars(
      [
        { date: "2026-12-14", revenueCents: 0 },
        { date: "2026-12-15", revenueCents: 2590 },
        { date: "2026-12-16", revenueCents: 10000 },
      ],
      "2026-12-16",
    );
    expect(bars[0]).toMatchObject({ dayLabel: "14/12", showValue: false, isToday: false });
    expect(bars[1]).toMatchObject({
      dayLabel: "15/12",
      revenueCents: 2590,
      showValue: true,
      isMax: false,
    });
    expect(bars[2]).toMatchObject({
      dayLabel: "16/12",
      revenueCents: 10000,
      showValue: true,
      isToday: true,
      isMax: true,
    });
  });

  it("periodo longo: valor so no maior dia, resto na lista de valores", () => {
    const daily = Array.from({ length: 30 }, (_, i) => ({
      date: `2026-11-${String(i + 1).padStart(2, "0")}`,
      revenueCents: i === 10 ? 50000 : 1000,
    }));
    const bars = dailyChartBars(daily, "2026-12-16");
    expect(bars.filter((b) => b.showValue)).toHaveLength(1);
    expect(bars[10].isMax).toBe(true);
    const page = read("src/app/(manager)/manager/finance/page.tsx");
    expect(page).toContain("Valores por dia");
    expect(page).toContain("var(--kg-chart)"); // barras nos tokens, visiveis nos dois temas
    expect(page).toContain("periodRangeLabel(period, now, custom)");
  });
});
