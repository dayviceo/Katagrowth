import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createOrderSchema } from "@/modules/orders/schemas";
import {
  OrderValidationError,
  assertOrderTransition,
  canTransitionOrder,
  makeShortCode,
  parseOrderSettings,
  priceCart,
  validateTableQr,
  type CatalogSnapshot,
} from "@/modules/orders/pricing";
import { DEFAULT_ORDER_SETTINGS } from "@/modules/orders/types";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const BURGER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const GROUP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BACON = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CHEDDAR = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function catalog(): CatalogSnapshot {
  return {
    products: [
      { id: BURGER, tenant_id: TENANT, name: "X-Burger", price_cents: 2590, is_available: true, deleted_at: null },
    ],
    groups: [
      { id: GROUP, tenant_id: TENANT, name: "Extras", is_required: false, min_choices: 0, max_choices: 2, deleted_at: null },
    ],
    options: [
      { id: BACON, tenant_id: TENANT, group_id: GROUP, name: "Bacon", extra_price_cents: 500, is_available: true, deleted_at: null },
      { id: CHEDDAR, tenant_id: TENANT, group_id: GROUP, name: "Cheddar", extra_price_cents: 400, is_available: true, deleted_at: null },
    ],
    productGroupIds: new Map([[BURGER, new Set([GROUP])]]),
  };
}

describe("FOOD ORDER - precificacao no servidor", () => {
  it("total recalculado do banco: itens + adicionais + taxa delivery", () => {
    const priced = priceCart(
      TENANT,
      [{ productId: BURGER, quantity: 2, note: null, addonOptionIds: [BACON, CHEDDAR] }],
      catalog(),
      "delivery",
      { ...DEFAULT_ORDER_SETTINGS, deliveryFeeCents: 700 },
    );
    expect(priced.subtotalCents).toBe((2590 + 500 + 400) * 2);
    expect(priced.deliveryFeeCents).toBe(700);
    expect(priced.totalCents).toBe((2590 + 900) * 2 + 700);
    expect(priced.items[0].productName).toBe("X-Burger");
    expect(priced.items[0].addons.map((a) => a.name)).toEqual(["Bacon", "Cheddar"]);
  });

  it("mesa e retirada nao pagam taxa de entrega", () => {
    for (const fulfillment of ["table", "pickup"] as const) {
      const priced = priceCart(
        TENANT,
        [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }],
        catalog(),
        fulfillment,
        { ...DEFAULT_ORDER_SETTINGS, deliveryFeeCents: 700 },
      );
      expect(priced.deliveryFeeCents).toBe(0);
      expect(priced.totalCents).toBe(2590);
    }
  });

  it("preco adulterado pelo cliente e descartado pelo schema", () => {
    const parsed = createOrderSchema.parse({
      tenantSlug: "cantina-teste",
      fulfillment: "pickup",
      customerName: "Dayvidson",
      paymentMethod: "pix",
      idempotencyKey: "chave-teste-123",
      totalCents: 1,
      items: [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [], priceCents: 1, unitPriceCents: 1 }],
    });
    expect(parsed).not.toHaveProperty("totalCents");
    expect(parsed.items[0]).not.toHaveProperty("priceCents");
    expect(parsed.items[0]).not.toHaveProperty("unitPriceCents");
  });

  it("item de outro tenant e recusado (isolamento)", () => {
    const cat = catalog();
    cat.products[0].tenant_id = OTHER;
    expect(() =>
      priceCart(TENANT, [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }], cat, "pickup", DEFAULT_ORDER_SETTINGS),
    ).toThrow(OrderValidationError);
  });

  it("adicional de outro tenant / fora do grupo / indisponivel e recusado", () => {
    const cat = catalog();
    cat.options[0].tenant_id = OTHER;
    expect(() =>
      priceCart(TENANT, [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [BACON] }], cat, "pickup", DEFAULT_ORDER_SETTINGS),
    ).toThrow(/não pertence/);

    const cat2 = catalog();
    cat2.productGroupIds = new Map();
    expect(() =>
      priceCart(TENANT, [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [BACON] }], cat2, "pickup", DEFAULT_ORDER_SETTINGS),
    ).toThrow(/não vale/);

    const cat3 = catalog();
    cat3.products[0].is_available = false;
    expect(() =>
      priceCart(TENANT, [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }], cat3, "pickup", DEFAULT_ORDER_SETTINGS),
    ).toThrow(/indisponível/);
  });

  it("grupo obrigatorio e maximo de escolhas sao respeitados", () => {
    const cat = catalog();
    cat.groups[0].is_required = true;
    cat.groups[0].min_choices = 1;
    expect(() =>
      priceCart(TENANT, [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }], cat, "pickup", DEFAULT_ORDER_SETTINGS),
    ).toThrow(/Escolha 1/);

    const cat2 = catalog();
    cat2.groups[0].max_choices = 1;
    expect(() =>
      priceCart(
        TENANT,
        [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [BACON, CHEDDAR] }],
        cat2,
        "pickup",
        DEFAULT_ORDER_SETTINGS,
      ),
    ).toThrow(/No máximo 1/);
  });

  it("pedidos pausados e pedido minimo bloqueiam", () => {
    expect(() =>
      priceCart(TENANT, [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }], catalog(), "pickup", {
        ...DEFAULT_ORDER_SETTINGS,
        accepting: false,
      }),
    ).toThrow(/não está aceitando/);
    expect(() =>
      priceCart(TENANT, [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }], catalog(), "pickup", {
        ...DEFAULT_ORDER_SETTINGS,
        minOrderCents: 5000,
      }),
    ).toThrow(/mínimo/);
  });
});

describe("FOOD ORDER - mesa, checkout e status", () => {
  it("QR de mesa valido devolve mesa; invalido/outro tenant/deletado recusa", () => {
    const qr = { tenant_id: TENANT, destination: "table", table_id: "t1", deleted_at: null };
    const table = { id: "t1", tenant_id: TENANT, number: 7, deleted_at: null };
    expect(validateTableQr(TENANT, qr, table)).toEqual({ tableId: "t1", tableNumber: 7 });
    expect(() => validateTableQr(TENANT, null, table)).toThrow(/inválido/);
    expect(() => validateTableQr(TENANT, { ...qr, tenant_id: OTHER }, table)).toThrow(/inválido/);
    expect(() => validateTableQr(TENANT, { ...qr, destination: "menu" }, table)).toThrow(/inválido/);
    expect(() => validateTableQr(TENANT, { ...qr, deleted_at: "2026-12-15" }, table)).toThrow(/inválido/);
    expect(() => validateTableQr(TENANT, qr, { ...table, deleted_at: "2026-12-15" })).toThrow(/não está ativa/);
  });

  it("checkout: mesa exige QR; delivery exige nome/telefone/endereco", () => {
    const base = {
      tenantSlug: "cantina-teste",
      paymentMethod: "pix" as const,
      idempotencyKey: "chave-teste-123",
      items: [{ productId: BURGER, quantity: 1, note: null, addonOptionIds: [] }],
    };
    expect(createOrderSchema.safeParse({ ...base, fulfillment: "table" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, fulfillment: "table", qrToken: "abc" }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, fulfillment: "delivery", customerName: "A" }).success).toBe(false);
    expect(
      createOrderSchema.safeParse({
        ...base,
        fulfillment: "delivery",
        customerName: "Dayvidson",
        customerPhone: "(47) 99999-0000",
        deliveryAddress: "Rua Teste, 123, Centro",
      }).success,
    ).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, fulfillment: "pickup" }).success).toBe(false);
  });

  it("transicoes seguem o enum real received->accepted->preparing->completed", () => {
    expect(canTransitionOrder("received", "accepted")).toBe(true);
    expect(canTransitionOrder("accepted", "preparing")).toBe(true);
    expect(canTransitionOrder("preparing", "completed")).toBe(true);
    expect(canTransitionOrder("received", "preparing")).toBe(false);
    expect(canTransitionOrder("completed", "cancelled")).toBe(false);
    expect(canTransitionOrder("preparing", "cancelled")).toBe(true);
    expect(() => assertOrderTransition("completed", "received")).toThrow(OrderValidationError);
  });

  it("config de pedidos: padrao seguro e valores invalidos descartados", () => {
    expect(parseOrderSettings(null)).toEqual(DEFAULT_ORDER_SETTINGS);
    expect(parseOrderSettings({ orders: { accepting: false, deliveryFeeCents: 700, minOrderCents: -5, etaMinutes: 40 } })).toEqual({
      accepting: false,
      deliveryFeeCents: 700,
      minOrderCents: 0,
      etaMinutes: 40,
      deliveryFallback: "default_fee",
      originLatitude: null,
      originLongitude: null,
    });
    expect(makeShortCode(() => 0)).toMatch(/^KG-[A-Z0-9]{4}$/);
  });
});

describe("FOOD ORDER - migration 0016 e isolamento estatico", () => {
  const migration = read("supabase/migrations/0016_food_order.sql");

  it("anon NAO ganha acesso a pedidos; service_role e authenticated sim", () => {
    expect(migration).not.toMatch(/on public\.orders for select to anon/);
    expect(migration).not.toMatch(/grant[^;]*on public\.orders to anon/);
    expect(migration).toContain('create policy "orders_service_role"');
    expect(migration).toContain("grant select, insert, update, delete on public.orders to authenticated");
    expect(migration).toContain("grant select, insert, update, delete on public.order_status_history to authenticated");
  });

  it("colunas, snapshots, idempotencia e visoes de adicionais existem", () => {
    for (const needle of [
      "fulfillment",
      "table_number",
      "delivery_address",
      "payment_method",
      "subtotal_cents",
      "delivery_fee_cents",
      "public_token",
      "short_code",
      "idempotency_key",
      "product_name",
      "addon_name",
      "public_menu_addon_groups",
      "public_menu_addon_options",
      "public_menu_product_addons",
    ]) {
      expect(migration).toContain(needle);
    }
  });

  it("criacao de pedido so no servidor com service_role; menu nao importa service_role", () => {
    const api = read("src/app/api/orders/route.ts");
    expect(api).toContain("createServiceRoleClient");
    expect(api).toContain('export const runtime = "edge"');
    const browser = read("src/modules/menu/components/MenuBrowser.tsx");
    expect(browser).not.toContain("service_role");
    expect(browser).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    const cart = read("src/modules/orders/components/OrderCart.tsx");
    expect(cart).not.toContain("service_role");
  });

  it("Manager: tenant da sessao, historico e auditoria na mudanca de status", () => {
    const actions = read("src/app/(manager)/manager/orders/actions.ts");
    expect(actions).toContain("getManagerContext");
    expect(actions).toContain("manager.tenantId");
    expect(actions).toContain("recordManagerAudit");
    const service = read("src/modules/orders/service.ts");
    expect(service).toContain("order_status_history");
    expect(service).toContain('.eq("tenant_id", tenantId)');
  });
});
