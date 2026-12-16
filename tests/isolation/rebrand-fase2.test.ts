import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  countLateOrders,
  countOpenByChannel,
  elapsedMinutes,
  formatElapsed,
  isLateOrder,
  lateThresholdMinutes,
  ORDER_CHANNEL_TABS,
} from "@/modules/orders/active-view";
import {
  canRegisterPayment,
  coarsePaymentMethod,
  EXACT_PAYMENT_LABELS,
  parseExactPaymentMethod,
} from "@/modules/orders/payment";
import {
  receiptChannelLabel,
  receiptItemLineTotalCents,
  receiptPaymentLabel,
  receiptWidthMm,
} from "@/modules/orders/receipt";
import { groupNavItems, NAV_GROUPS, quickActionsForItems } from "@/lib/manager/nav-groups";
import { MANAGER_NAV, navForRole } from "@/lib/auth/roles";
import { parseOrderListParams } from "@/modules/orders/list-view";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const ordersPage = read("src/app/(manager)/manager/orders/page.tsx");
const ordersActions = read("src/app/(manager)/manager/orders/actions.ts");
const nav = read("src/components/manager/ManagerNav.tsx");
const notifications = read("src/app/(manager)/manager/notifications/page.tsx");
const receiptPrint = read("src/modules/orders/components/ReceiptPrint.tsx");

const NOW = Date.parse("2026-12-16T23:00:00.000Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

describe("rebrand fase 2 — Pedidos Ativos", () => {
  it("abas só de canal real, sem Comandas inventada", () => {
    const labels = ORDER_CHANNEL_TABS.map((t) => t.label);
    expect(labels).toContain("Mesas");
    expect(labels).toContain("Delivery");
    expect(labels).toContain("Retirada");
    expect(labels.join(" ")).not.toMatch(/comanda/i);
  });

  it("contadores por canal contam só abertos do conjunto carregado", () => {
    const counts = countOpenByChannel([
      { fulfillment: "table", status: "received" },
      { fulfillment: "table", status: "preparing" },
      { fulfillment: "table", status: "completed" },
      { fulfillment: "delivery", status: "ready" },
      { fulfillment: "pickup", status: "cancelled" },
    ] as never);
    expect(counts.table).toBe(2);
    expect(counts.delivery).toBe(1);
    expect(counts.pickup).toBe(0);
  });

  it("atrasado: aberto além do limiar; fechado nunca; limiar do ETA ou 30", () => {
    expect(lateThresholdMinutes(null)).toBe(30);
    expect(lateThresholdMinutes(45)).toBe(45);
    expect(lateThresholdMinutes(0)).toBe(30);
    expect(isLateOrder({ status: "preparing", created_at: ago(31) }, NOW)).toBe(true);
    expect(isLateOrder({ status: "preparing", created_at: ago(30) }, NOW)).toBe(false);
    expect(isLateOrder({ status: "completed", created_at: ago(300) }, NOW)).toBe(false);
    expect(countLateOrders([{ status: "received", created_at: ago(90) }], NOW, 45)).toBe(1);
    expect(elapsedMinutes(ago(23), NOW)).toBe(23);
    expect(formatElapsed(0)).toBe("agora");
    expect(formatElapsed(65)).toBe("1h05");
  });

  it("status=atrasados não vira status de banco", () => {
    const filter = parseOrderListParams({ status: "atrasados" });
    expect(filter.status).toBeNull();
    expect(filter.group).toBe("abertos");
  });
});

describe("rebrand fase 2 — pagamento em um toque", () => {
  it("cinco formas exatas com rótulo; fora da lista é recusado", () => {
    expect(Object.values(EXACT_PAYMENT_LABELS)).toEqual([
      "Pix",
      "Cartão de Crédito",
      "Cartão de Débito",
      "Dinheiro",
      "Outros",
    ]);
    expect(parseExactPaymentMethod("credit_card")).toBe("credit_card");
    expect(parseExactPaymentMethod("boleto")).toBeNull();
  });

  it("mapeamento para o banco sem mentir: crédito/débito=card, outros=null", () => {
    expect(coarsePaymentMethod("pix")).toBe("pix");
    expect(coarsePaymentMethod("cash")).toBe("cash");
    expect(coarsePaymentMethod("credit_card")).toBe("card");
    expect(coarsePaymentMethod("debit_card")).toBe("card");
    expect(coarsePaymentMethod("other")).toBeNull();
  });

  it("só dono/gerente/atendente registram pagamento", () => {
    expect(canRegisterPayment("owner")).toBe(true);
    expect(canRegisterPayment("manager")).toBe(true);
    expect(canRegisterPayment("staff")).toBe(true);
    expect(canRegisterPayment("waiter")).toBe(false);
    expect(canRegisterPayment("courier")).toBe(false);
    expect(canRegisterPayment("kitchen")).toBe(false);
  });

  it("servidor valida papel e audita a forma exata", () => {
    expect(ordersActions).toContain("registerPaymentAction");
    expect(ordersActions).toContain("canRegisterPayment");
    expect(ordersActions).toContain("order.payment_registered");
    expect(ordersActions).toContain("method_exact");
  });
});

describe("rebrand fase 2 — menu agrupado e barra", () => {
  it("grupos só com telas existentes; dono vê os três grupos", () => {
    const known = new Set(MANAGER_NAV.map((i) => i.href));
    for (const group of NAV_GROUPS) {
      for (const href of group.hrefs) expect(known.has(href)).toBe(true);
    }
    const grouped = groupNavItems(navForRole("owner"));
    expect(grouped.map((g) => g.title)).toEqual(["Operação", "Financeiro", "Administração"]);
    const total = grouped.reduce((n, g) => n + g.items.length, 0);
    expect(total).toBe(navForRole("owner").length);
  });

  it("garçom só recebe o grupo dele; item desconhecido não some", () => {
    const grouped = groupNavItems(navForRole("waiter"));
    expect(grouped).toHaveLength(1);
    expect(grouped[0].items.map((i) => i.href)).toEqual(["/manager/orders", "/manager/waiter"]);
    const withNew = groupNavItems([{ href: "/manager/nova-tela", label: "Nova" }]);
    expect(withNew[0].title).toBe("Outras telas");
  });

  it("ações rápidas só para telas do papel", () => {
    const waiterActions = quickActionsForItems(navForRole("waiter")).map((a) => a.href);
    expect(waiterActions).not.toContain("/manager/qr");
    expect(waiterActions).not.toContain("/manager/kitchen");
    const ownerActions = quickActionsForItems(navForRole("owner")).map((a) => a.href);
    expect(ownerActions).toContain("/manager/qr");
    expect(ownerActions).toContain("/manager/kitchen");
  });

  it("badge de pedidos e folhas acessíveis preservados", () => {
    expect(nav).toContain("data-orders-badge");
    expect(nav).toContain("Escape");
    expect(nav).not.toContain("bg-ink-900");
  });
});

describe("rebrand fase 2 — cupom térmico e avisos", () => {
  it("larguras 58/80 com padrão 80; inválida cai no padrão", () => {
    expect(receiptWidthMm(58)).toBe(58);
    expect(receiptWidthMm("58")).toBe(58);
    expect(receiptWidthMm(80)).toBe(80);
    expect(receiptWidthMm("banana")).toBe(80);
  });

  it("cupom só com dado real: canal, pagamento e total da linha", () => {
    expect(receiptChannelLabel({ fulfillment: "table", table_number: 5 })).toBe("MESA 5");
    expect(receiptChannelLabel({ fulfillment: "pickup" })).toBe("RETIRADA NO BALCÃO");
    expect(receiptPaymentLabel("pix")).toBe("Pix");
    expect(receiptPaymentLabel(null)).toBe("Não registrado");
    expect(
      receiptItemLineTotalCents({
        quantity: 2,
        unit_price_cents: 2590,
        addons: [{ id: "a", addon_option_id: null, addon_name: "Bacon", price_cents: 500 }],
      }),
    ).toBe(6180);
  });

  it("impressão isola o cupom e telefone não entra", () => {
    expect(receiptPrint).toContain("@media print");
    expect(receiptPrint).toContain("kg-receipt-root");
    expect(receiptPrint).not.toContain("customer_contact");
  });

  it("avisos sem cor fixa ilegível e vencido rebaixado", () => {
    expect(notifications).not.toContain("bg-ink-900");
    expect(notifications).toContain("Expirado");
    expect(notifications).toContain("displayNotificationText");
  });
});
