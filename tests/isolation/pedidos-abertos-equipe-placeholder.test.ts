import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  filterOrders,
  groupOrders,
  matchesOrderSearch,
  orderListHref,
  parseOrderListParams,
  toOrderListItem,
} from "@/modules/orders/list-view";
import {
  productInitial,
  productPlaceholderTone,
  PRODUCT_PLACEHOLDER_TONES,
} from "@/modules/catalog/placeholder";
import type { OrderWithItems } from "@/modules/orders/types";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

/**
 * Sprint 3 Parte C — pedidos abertos primeiro + equipe + placeholder:
 * 1) lista abre nos abertos, fechados em aba separada;
 * 2) busca por código/nome/telefone e filtro por tipo sobre o
 *    conjunto já carregado (sem consulta extra);
 * 3) telefone só no detalhe, ausente da estrutura da lista;
 * 4) equipe: lista antes do formulário de cadastro;
 * 5) placeholder de produto sem foto digno e consistente.
 */

function order(partial: Partial<OrderWithItems>): OrderWithItems {
  return {
    id: "o1",
    tenant_id: "t1",
    table_id: null,
    table_number: null,
    fulfillment: "delivery",
    customer_name: "João Silva",
    customer_contact: "(47) 99999-1234",
    delivery_address: "Rua A, 10",
    address_reference: null,
    delivery_zone_id: null,
    delivery_zone_name: null,
    delivery_eta_minutes: null,
    delivery_latitude: null,
    delivery_longitude: null,
    delivery_cep: null,
    delivery_street: null,
    delivery_number: null,
    delivery_district: null,
    delivery_complement: null,
    delivery_city: null,
    delivery_uf: null,
    payment_method: "pix",
    status: "received",
    subtotal_cents: 2590,
    delivery_fee_cents: 0,
    coupon_id: null,
    coupon_code: null,
    discount_cents: 0,
    total_cents: 2590,
    notes: null,
    rating: null,
    rating_comment: null,
    rated_at: null,
    cancel_reason: null,
    cancelled_by: null,
    cancelled_at: null,
    table_selection: null,
    assigned_member_id: null,
    assigned_at: null,
    delivery_started_at: null,
    assignment_state: null,
    assignment_deadline_at: null,
    assignment_declined_member_ids: [],
    short_code: "KG-AB12",
    public_token: null,
    created_at: "2026-12-16T12:00:00Z",
    updated_at: "2026-12-16T12:00:00Z",
    items: [],
    ...partial,
  };
}

const baseFilter = { group: "abertos" as const, status: null, fulfillment: null, query: "" };

describe("Parte C — abertos primeiro, fechados separados", () => {
  const mixed = [
    order({ id: "fechado-novo", status: "completed" }),
    order({ id: "aberto-1", status: "received" }),
    order({ id: "cancelado", status: "cancelled" }),
    order({ id: "aberto-2", status: "ready" }),
    order({ id: "aberto-3", status: "preparing" }),
    order({ id: "aberto-4", status: "accepted" }),
  ];

  it("agrupa sem misturar e preserva a ordem dentro de cada grupo", () => {
    const grouped = groupOrders(mixed);
    expect(grouped.abertos.map((o) => o.id)).toEqual(["aberto-1", "aberto-2", "aberto-3", "aberto-4"]);
    expect(grouped.fechados.map((o) => o.id)).toEqual(["fechado-novo", "cancelado"]);
  });

  it("padrão sem parâmetros é a aba de abertos", () => {
    expect(parseOrderListParams({})).toEqual(baseFilter);
    expect(parseOrderListParams({ aba: "fechados" }).group).toBe("fechados");
    expect(parseOrderListParams({ aba: "qualquer" }).group).toBe("abertos");
  });

  it("link antigo ?status=completed abre nos fechados; status inválido cai no padrão", () => {
    const parsed = parseOrderListParams({ status: "completed" });
    expect(parsed.group).toBe("fechados");
    expect(parsed.status).toBe("completed");
    expect(parseOrderListParams({ status: "inventado" })).toEqual(baseFilter);
    expect(parseOrderListParams({ tipo: "inventado" }).fulfillment).toBeNull();
  });

  it("filtro da aba nunca vaza status da outra aba", () => {
    expect(filterOrders(mixed, baseFilter).map((o) => o.id)).not.toContain("fechado-novo");
    const fechados = filterOrders(mixed, { ...baseFilter, group: "fechados" });
    expect(fechados.map((o) => o.id)).toEqual(["fechado-novo", "cancelado"]);
    const soNovos = filterOrders(mixed, { ...baseFilter, status: "received" });
    expect(soNovos.map((o) => o.id)).toEqual(["aberto-1"]);
  });

  it("href preserva busca/filtro entre abas e chips", () => {
    expect(orderListHref({ group: "abertos" })).toBe("/manager/orders");
    expect(orderListHref({ group: "fechados", fulfillment: "table", query: "maria" })).toBe(
      "/manager/orders?aba=fechados&tipo=table&q=maria",
    );
    expect(orderListHref({ group: "fechados", status: "cancelled" })).toBe(
      "/manager/orders?status=cancelled",
    );
  });
});

describe("Parte C — busca por código, nome e telefone", () => {
  const target = order({});

  it("código com/sem prefixo, caixa e #", () => {
    expect(matchesOrderSearch(target, "KG-AB12")).toBe(true);
    expect(matchesOrderSearch(target, "ab12")).toBe(true);
    expect(matchesOrderSearch(target, "#kg-ab")).toBe(true);
    expect(matchesOrderSearch(target, "KG-ZZ99")).toBe(false);
  });

  it("nome sem acento e parcial", () => {
    expect(matchesOrderSearch(target, "joao")).toBe(true);
    expect(matchesOrderSearch(target, "JOÃO SIL")).toBe(true);
    expect(matchesOrderSearch(target, "maria")).toBe(false);
  });

  it("telefone por dígitos, com ou sem máscara", () => {
    expect(matchesOrderSearch(target, "999991234")).toBe(true);
    expect(matchesOrderSearch(target, "(47) 99999")).toBe(true);
    expect(matchesOrderSearch(target, "98888-0000")).toBe(false);
    // Dígito solto não casa telefone inteiro.
    expect(matchesOrderSearch(target, "9")).toBe(false);
  });

  it("busca vazia casa tudo; pedido sem nome/telefone não quebra", () => {
    expect(matchesOrderSearch(target, "  ")).toBe(true);
    const anon = order({ customer_name: null, customer_contact: null, short_code: null });
    expect(matchesOrderSearch(anon, "joao")).toBe(false);
    expect(matchesOrderSearch(anon, "")).toBe(true);
  });

  it("busca combinada com aba na lista filtrada", () => {
    const list = [
      order({ id: "a", status: "received", customer_name: "Maria" }),
      order({ id: "b", status: "completed", customer_name: "Maria" }),
    ];
    expect(filterOrders(list, { ...baseFilter, query: "maria" }).map((o) => o.id)).toEqual(["a"]);
  });
});

describe("Parte C — filtro por tipo mesa/delivery/retirada", () => {
  const list = [
    order({ id: "mesa", fulfillment: "table", table_number: 3 }),
    order({ id: "delivery", fulfillment: "delivery" }),
    order({ id: "retirada", fulfillment: "pickup" }),
  ];

  it("cada tipo filtra só o seu", () => {
    expect(filterOrders(list, { ...baseFilter, fulfillment: "table" }).map((o) => o.id)).toEqual(["mesa"]);
    expect(filterOrders(list, { ...baseFilter, fulfillment: "delivery" }).map((o) => o.id)).toEqual(["delivery"]);
    expect(filterOrders(list, { ...baseFilter, fulfillment: "pickup" }).map((o) => o.id)).toEqual(["retirada"]);
    expect(filterOrders(list, baseFilter)).toHaveLength(3);
  });
});

describe("Parte C — telefone só no detalhe", () => {
  it("estrutura da lista não carrega customer_contact nem o número", () => {
    const item = toOrderListItem(order({}));
    expect("customer_contact" in item).toBe(false);
    expect(JSON.stringify(item)).not.toContain("99999-1234");
    expect(JSON.stringify(item)).not.toContain("47999991234");
    // O resto da operação continua na lista.
    expect(item.customer_name).toBe("João Silva");
    expect(item.short_code).toBe("KG-AB12");
  });

  it("página: telefone só dentro de Detalhes do pedido", () => {
    const page = read("src/app/(manager)/manager/orders/page.tsx");
    expect(page).toContain("toOrderListItem(order)");
    expect(page).toContain("Detalhes do pedido");
    const detailStart = page.indexOf("Detalhes do pedido");
    const phoneRender = page.indexOf("Telefone do cliente");
    expect(phoneRender).toBeGreaterThan(detailStart);
    // Card da lista não imprime o contato ao lado do nome.
    expect(page).not.toContain("order.customer_contact ?");
    // O contato só entra no card como prop do detalhe, nunca no resumo.
    expect(page).toContain("customerContact={order.customer_contact}");
  });

  it("ações, matriz, modal, reatribuição, polling e busca preservados na página", () => {
    const page = read("src/app/(manager)/manager/orders/page.tsx");
    expect(page).toContain("allowedOrderActions(role, order, memberId)");
    expect(page).toContain("ManagerCancelOrder");
    expect(page).toContain("reassignOrderAction");
    expect(page).toContain("OrdersAutoRefresh");
    expect(page).toContain("openOrdersSignature(orders");
    expect(page).toContain('name="q"');
    expect(page).toContain("parseOrderListParams(searchParams)");
    expect(page).toContain("filterOrders(orders, filter)");
  });
});

describe("Parte C — equipe: lista antes do cadastro", () => {
  const page = read("src/app/(manager)/manager/team/page.tsx");

  it("seção de funcionários aparece antes do formulário", () => {
    const listAt = page.indexOf('aria-label="Funcionários"');
    const formAt = page.indexOf("action={inviteTeamMemberAction}");
    expect(listAt).toBeGreaterThan(-1);
    expect(formAt).toBeGreaterThan(listAt);
  });

  it("cadastro recolhível com botão real, aberto quando a equipe está vazia", () => {
    expect(page).toContain("<details open={members.length === 0}");
    expect(page).toContain("+ Cadastrar funcionário");
    expect(page).toContain("Cadastrar e convidar");
  });

  it("convite, link, WhatsApp, e-mail, escala e permissões preservados", () => {
    expect(page).toContain("InviteLinkActions");
    expect(page).toContain("inviteWhatsAppUrl");
    expect(page).toContain("emailConfigured");
    expect(page).toContain("saveMemberScheduleAction");
    expect(page).toContain("canManageTeam(manager.role)");
    expect(page).toContain("regenerateInviteLinkAction");
    expect(page).toContain("removePendingInviteAction");
  });
});

describe("Parte C — placeholder de produto sem foto", () => {
  it("inicial digna: primeira letra, maiúscula, sem quebrar no vazio", () => {
    expect(productInitial("X-Burger")).toBe("X");
    expect(productInitial("  açaí 500ml")).toBe("A");
    expect(productInitial("")).toBe("?");
    expect(productInitial("   ")).toBe("?");
  });

  it("cor suave determinística: mesmo nome, mesmo tom", () => {
    expect(productPlaceholderTone("X-Burger")).toBe(productPlaceholderTone("x-burger"));
    expect(PRODUCT_PLACEHOLDER_TONES).toContain(productPlaceholderTone("Pizza"));
    for (const tone of PRODUCT_PLACEHOLDER_TONES) {
      expect(tone.background).toMatch(/^bg-/);
      expect(tone.initial).toMatch(/^text-/);
    }
  });

  it("componente consistente na lista e no detalhe, sem letra crua antiga", () => {
    const catalog = read("src/app/(manager)/manager/catalog/page.tsx");
    const detail = read("src/app/(manager)/manager/catalog/products/[id]/page.tsx");
    const component = read("src/modules/catalog/components/ProductPhotoPlaceholder.tsx");
    expect(catalog).toContain("<ProductPhotoPlaceholder name={p.name} />");
    expect(catalog).not.toContain("charAt(0)");
    expect(detail).toContain("<ProductPhotoPlaceholder name={product.name}");
    expect(component).toContain('aria-hidden="true"');
    expect(component).toContain("productInitial(name)");
  });
});
