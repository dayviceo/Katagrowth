import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  assertCustomerCanCancel,
  canCustomerCancel,
  canRateOrder,
  categoryAnchorId,
  checkoutDraftStorageKey,
  formatPhoneBR,
  isValidPhoneBR,
  isValidRating,
  menuViewStorageKey,
  parseCheckoutDraft,
  parseCustomerProfile,
  parseLastMenuPath,
  parseMenuViewMode,
  serializeCustomerProfile,
  validateCheckoutFields,
} from "@/modules/orders/customer";
import { cancelOrderSchema, rateOrderSchema } from "@/modules/orders/schemas";
import { filterMenuCategories } from "@/modules/menu/helpers";
import type { MenuCategoryWithProducts } from "@/modules/menu/types";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

describe("UX cliente - menu organizado (categorias, lista/grade)", () => {
  it("categoria vazia (ex.: Combos sem itens) nao aparece como secao", () => {
    const categories = [
      { id: "c1", tenant_id: "t", name: "Combos", sort_order: 0, products: [] },
      {
        id: "c2",
        tenant_id: "t",
        name: "Lanches",
        sort_order: 1,
        products: [
          {
            id: "p1",
            tenant_id: "t",
            category_id: "c2",
            name: "X-Burger",
            description: null,
            price_cents: 2590,
            is_available: true,
            is_featured: false,
            sort_order: 0,
            image_url: null,
          },
        ],
      },
    ] as MenuCategoryWithProducts[];
    expect(filterMenuCategories(categories, "").map((c) => c.name)).toEqual(["Lanches"]);
    expect(filterMenuCategories(categories, "burger").map((c) => c.name)).toEqual(["Lanches"]);
    expect(filterMenuCategories(categories, "pizza")).toEqual([]);
  });

  it("preferencia lista/grade: parse defensivo e chave por restaurante", () => {
    expect(parseMenuViewMode("grid")).toBe("grid");
    expect(parseMenuViewMode("list")).toBe("list");
    expect(parseMenuViewMode("banana")).toBeNull();
    expect(parseMenuViewMode(null)).toBeNull();
    expect(menuViewStorageKey("cantina-teste")).toBe("katagrowth-menu-view-cantina-teste");
    expect(categoryAnchorId("abc")).toBe("categoria-abc");
  });

  it("4 templates usam toolbar fixa, ancora de categoria e lista/grade", () => {
    for (const file of [
      "src/modules/menu/components/templates/minimal.tsx",
      "src/modules/menu/components/templates/premium.tsx",
      "src/modules/menu/components/templates/fastFood.tsx",
      "src/modules/menu/components/templates/natural.tsx",
    ]) {
      const src = read(file);
      expect(src).toContain("MenuToolbar");
      expect(src).toContain("categoryAnchorId(category.id)");
      expect(src).toContain("scroll-mt-36");
      expect(src).toContain('viewMode === "grid"');
      // Sem foto compacto em lista e grade.
      expect(src).toContain("emptyClassName");
    }
    const shared = read("src/modules/menu/components/templates/shared.tsx");
    expect(shared).toContain("IntersectionObserver");
    expect(shared).toContain("aria-pressed={viewMode ===");
    expect(shared).toContain("scrollIntoView");
  });

  it("Premium: nome nao sobrepoe banner nem logo sobrepoe subtitulo", () => {
    const premium = read("src/modules/menu/components/templates/premium.tsx");
    expect(premium).not.toContain("absolute inset-x-0 bottom-0");
    expect(premium).not.toContain("drop-shadow");
    expect(premium).toContain("text-white"); // Premium escuro: texto branco AA, nome fora da foto
  });
});

describe("UX cliente - dados salvos e rascunho (voltar sem perder)", () => {
  it("perfil global no aparelho: parse/serialize defensivos", () => {
    const raw = serializeCustomerProfile({
      name: " DayVi ",
      phone: "(47) 99999-1234",
      address: "Rua A, 10",
      reference: "",
    });
    expect(parseCustomerProfile(raw)).toEqual({
      name: "DayVi",
      phone: "(47) 99999-1234",
      address: "Rua A, 10",
      reference: "",
    });
    expect(parseCustomerProfile("nao-e-json")).toBeNull();
    expect(parseCustomerProfile(null)).toBeNull();
    expect(parseCustomerProfile("{}")).toBeNull();
  });

  it("rascunho do checkout por restaurante preserva tudo, inclusive idempotencia", () => {
    const draft = parseCheckoutDraft(
      JSON.stringify({
        fulfillment: "pickup",
        name: "DayVi",
        phone: "47999991234",
        address: "Rua A",
        reference: "portao",
        payment: "cash",
        notes: "sem cebola",
        idempotencyKey: "chave-123456",
      }),
    );
    expect(draft).toMatchObject({
      fulfillment: "pickup",
      name: "DayVi",
      payment: "cash",
      idempotencyKey: "chave-123456",
    });
    expect(parseCheckoutDraft("{quebrado")).toBeNull();
    expect(parseCheckoutDraft(JSON.stringify({ fulfillment: "voo", payment: "cheque" }))).toMatchObject({
      fulfillment: "delivery",
      payment: "pix",
    });
    expect(checkoutDraftStorageKey("cantina-teste")).toBe("katagrowth-checkout-cantina-teste");
  });

  it("ultimo cardapio so aceita caminho interno do proprio restaurante", () => {
    expect(parseLastMenuPath("/menu/cantina-teste?mesa=1&qr=abc", "cantina-teste")).toBe(
      "/menu/cantina-teste?mesa=1&qr=abc",
    );
    expect(parseLastMenuPath("https://evil.example/menu/cantina-teste", "cantina-teste")).toBe(
      "/menu/cantina-teste",
    );
    expect(parseLastMenuPath("/menu/outro", "cantina-teste")).toBe("/menu/cantina-teste");
    expect(parseLastMenuPath(null, "cantina-teste")).toBe("/menu/cantina-teste");
  });

  it("checkout persiste rascunho, pre-preenche perfil e permite apagar", () => {
    const cart = read("src/modules/orders/components/OrderCart.tsx");
    expect(cart).toContain("parseCheckoutDraft");
    expect(cart).toContain("parseCustomerProfile");
    expect(cart).toContain("Apagar meus dados salvos");
    expect(cart).toContain("Continuar comprando");
    expect(cart).toContain("removeItem(checkoutDraftStorageKey(tenantSlug))");
    const browser = read("src/modules/menu/components/MenuBrowser.tsx");
    expect(browser).toContain("popstate");
    expect(browser).toContain("pushState");
    expect(browser).toContain("Mesa {tableNumber} — pedido para esta mesa");
    expect(browser).toContain("sticky top-[var(--active-order-h,0px)]");
  });
});

describe("UX cliente - telefone e validacao inline", () => {
  it("mascara e validacao de telefone BR", () => {
    expect(formatPhoneBR("47999991369")).toBe("(47) 99999-1369");
    expect(formatPhoneBR("4733331234")).toBe("(47) 3333-1234");
    expect(formatPhoneBR("5547999991369")).toBe("(47) 99999-1369");
    expect(isValidPhoneBR("(47) 99999-1369")).toBe(true);
    expect(isValidPhoneBR("4799991369")).toBe(true);
    expect(isValidPhoneBR("123")).toBe(false);
    expect(isValidPhoneBR("(47) 89999-1369")).toBe(false);
  });

  it("erros por campo conforme o modo de entrega", () => {
    expect(
      validateCheckoutFields({ fulfillment: "delivery", name: "", phone: "123", address: "Rua" }),
    ).toEqual({
      name: expect.any(String),
      phone: expect.any(String),
      address: expect.any(String),
    });
    expect(
      validateCheckoutFields({
        fulfillment: "delivery",
        name: "DayVi",
        phone: "(47) 99999-1369",
        address: "Rua Nove de Agosto, 255",
      }),
    ).toEqual({});
    expect(validateCheckoutFields({ fulfillment: "table", name: "", phone: "", address: "" })).toEqual({});
    expect(
      validateCheckoutFields({ fulfillment: "pickup", name: "DayVi", phone: "", address: "" }),
    ).toEqual({});
  });
});

describe("UX cliente - cancelamento e avaliacao (regras)", () => {
  it("cliente cancela so em received; depois do aceite, recusa honesta", () => {
    expect(canCustomerCancel("received")).toBe(true);
    for (const status of ["accepted", "preparing", "completed", "cancelled"] as const) {
      expect(canCustomerCancel(status)).toBe(false);
      expect(() => assertCustomerCanCancel(status)).toThrow();
    }
    expect(() => assertCustomerCanCancel("received")).not.toThrow();
    expect(() => assertCustomerCanCancel("accepted")).toThrow(/fale direto com o restaurante/);
  });

  it("avaliacao 1-5, uma vez, so apos concluir", () => {
    expect(isValidRating(5)).toBe(true);
    expect(isValidRating(0)).toBe(false);
    expect(isValidRating(6)).toBe(false);
    expect(isValidRating(4.5)).toBe(false);
    expect(canRateOrder("completed", null)).toBe(true);
    expect(canRateOrder("completed", 5)).toBe(false);
    expect(canRateOrder("preparing", null)).toBe(false);
    expect(rateOrderSchema.parse({ rating: 5 }).rating).toBe(5);
    expect(rateOrderSchema.safeParse({ rating: 9 }).success).toBe(false);
    expect(cancelOrderSchema.parse({}).reason).toBeNull();
    expect(cancelOrderSchema.parse({ reason: " pedi errado " }).reason).toBe("pedi errado");
  });

  it("servidor valida token/status e grava historico + auditoria", () => {
    const service = read("src/modules/orders/service.ts");
    expect(service).toContain("cancelOrderByCustomer");
    expect(service).toContain('.eq("status", "received")');
    expect(service).toContain("cancelled_by: \"customer\"");
    expect(service).toContain("rateOrderByCustomer");
    expect(service).toContain('.is("rating", null)');
    expect(service).toContain("recordCustomerAudit");
    expect(service).toContain("buildReorderLines");
    for (const route of ["cancel", "rating", "reorder"]) {
      const file = `src/app/api/orders/[token]/${route}/route.ts`;
      expect(existsSync(path.join(root, file))).toBe(true);
      expect(read(file)).toContain('export const runtime = "edge"');
      expect(read(file)).toContain("createServiceRoleClient");
    }
  });

  it("acompanhamento: conclusao, avaliacao, voltar, pedir de novo, modal", () => {
    const tracking = read("src/modules/orders/components/OrderTracking.tsx");
    // Mensagens por status/modo vivem em customer.ts (equipe/operacao).
    expect(read("src/modules/orders/customer.ts")).toContain("Pedido concluído. Obrigado!");
    expect(tracking).toContain("trackingMessage");
    expect(tracking).toContain("Como foi seu pedido?");
    expect(tracking).toContain("Voltar ao cardápio");
    expect(tracking).toContain("Pedir de novo");
    expect(tracking).toContain("Cancelar este pedido?");
    // Etapa 3: modal na casca única (aria-modal/foco/Escape vivem nela).
    expect(tracking).toContain('from "@/components/ui/dialog"');
    expect(read("src/components/ui/dialog.tsx")).toContain('aria-modal="true"');
    expect(tracking).not.toContain("confirmo");
  });

  it("Manager: sem checkbox confirmo; cancelar abre modal com motivo", () => {
    const page = read("src/app/(manager)/manager/orders/page.tsx");
    const actions = read("src/app/(manager)/manager/orders/actions.ts");
    const modal = read("src/modules/orders/components/ManagerCancelOrder.tsx");
    expect(page).not.toContain("confirm_cancel");
    expect(page).toContain("ManagerCancelOrder");
    expect(actions).not.toContain("confirm_cancel");
    expect(actions).toContain("cancel_reason");
    expect(modal).toContain("Dialog"); // casca unica com aria-modal em ui/dialog.tsx
expect(read("src/components/ui/dialog.tsx")).toContain('aria-modal="true"');
    expect(modal).toContain("Sim, cancelar pedido");
    expect(modal).not.toContain('type="checkbox"');
  });
});

describe("UX cliente - migration 0019", () => {
  it("colunas de avaliacao/cancelamento, sem grant anon", () => {
    const migration = read("supabase/migrations/0019_ux_cliente.sql");
    for (const column of ["rating", "rating_comment", "rated_at", "cancel_reason", "cancelled_by", "cancelled_at"]) {
      expect(migration).toContain(`add column if not exists ${column}`);
    }
    expect(migration).toContain("rating >= 1 and rating <= 5");
    expect(migration).toContain("'customer', 'restaurant'");
    expect(migration.toLowerCase()).not.toMatch(/grant[^;]*to anon/);
    expect(migration.toLowerCase()).not.toContain("create policy");
  });
});
