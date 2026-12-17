import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkCoupon,
  couponDiscountCents,
  customerKey,
  filterCustomers,
  normalizeCouponCode,
  renderWhatsappMessage,
  summarizeCustomers,
  whatsappLink,
  type Coupon,
  type CrmOrder,
} from "@/modules/crm/calc";
import { couponSchema } from "@/modules/crm/schemas";
import { createOrderSchema } from "@/modules/orders/schemas";
import { ordersCsv } from "@/modules/finance/export";

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");

function coupon(partial: Partial<Coupon>): Coupon {
  return {
    id: "c1",
    tenant_id: "t1",
    code: "BEMVINDO10",
    description: null,
    kind: "percent",
    percent_off: 10,
    amount_cents: null,
    min_subtotal_cents: 0,
    starts_at: null,
    ends_at: null,
    max_uses: null,
    max_uses_per_customer: null,
    is_active: true,
    deleted_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...partial,
  };
}

describe("cupom — regra pura (mesma da RPC claim_coupon)", () => {
  it("normaliza código e calcula % com piso, fixo com teto no subtotal", () => {
    expect(normalizeCouponCode(" bem vindo10 ")).toBe("BEMVINDO10");
    expect(couponDiscountCents(coupon({}), 2590)).toBe(259);
    expect(couponDiscountCents(coupon({ percent_off: 33 }), 1000)).toBe(330);
    expect(
      couponDiscountCents(coupon({ kind: "fixed", percent_off: null, amount_cents: 5000 }), 3000),
    ).toBe(3000);
    expect(couponDiscountCents(coupon({}), 0)).toBe(0);
  });

  it("recusa inativo, fora da validade, abaixo do mínimo e limites", () => {
    const base = { subtotalCents: 5000, customerKey: "tel:47999991234", uses: 0, customerUses: 0 };
    expect(checkCoupon(null, base).ok).toBe(false);
    expect(checkCoupon(coupon({ is_active: false }), base).error).toMatch(/inválido ou inativo/);
    expect(
      checkCoupon(coupon({ ends_at: "2026-12-01T00:00:00Z" }), base, new Date("2026-12-17T12:00:00Z")).error,
    ).toMatch(/venceu/);
    expect(
      checkCoupon(coupon({ starts_at: "2027-01-01T00:00:00Z" }), base, new Date("2026-12-17T12:00:00Z")).error,
    ).toMatch(/ainda não começou/);
    expect(checkCoupon(coupon({ min_subtotal_cents: 6000 }), base).error).toMatch(/a partir de R\$ 60,00/);
    expect(checkCoupon(coupon({ max_uses: 5 }), { ...base, uses: 5 }).error).toMatch(/limite de usos/);
    expect(
      checkCoupon(coupon({ max_uses_per_customer: 1 }), { ...base, customerUses: 1 }).error,
    ).toMatch(/número máximo/);
    expect(
      checkCoupon(coupon({ max_uses_per_customer: 1 }), { ...base, customerKey: null }).error,
    ).toMatch(/nome e telefone/);
    expect(checkCoupon(coupon({}), base)).toEqual({ ok: true, discountCents: 500, error: null });
  });

  it("schema do Manager valida tipo/validade e normaliza o código", () => {
    const ok = couponSchema.safeParse({
      code: " volta10 ",
      description: null,
      kind: "percent",
      percentOff: 10,
      amountCents: null,
      minSubtotalCents: 0,
      startsAt: null,
      endsAt: null,
      maxUses: null,
      maxUsesPerCustomer: 1,
      isActive: true,
    });
    expect(ok.success && ok.data.code).toBe("VOLTA10");
    expect(
      couponSchema.safeParse({
        code: "X1",
        description: null,
        kind: "percent",
        percentOff: null,
        amountCents: null,
        minSubtotalCents: 0,
        startsAt: null,
        endsAt: null,
        maxUses: null,
        maxUsesPerCustomer: null,
        isActive: true,
      }).success,
    ).toBe(false);
  });

  it("checkout só manda o código; desconto enviado pelo cliente é descartado", () => {
    const parsed = createOrderSchema.parse({
      tenantSlug: "cantina-teste",
      fulfillment: "pickup",
      customerName: "João",
      paymentMethod: "pix",
      couponCode: "BEMVINDO10",
      discountCents: 99999,
      totalCents: 1,
      idempotencyKey: "chave-teste-1",
      items: [{ productId: "11111111-1111-4111-8111-111111111111", quantity: 1, addonOptionIds: [] }],
    }) as Record<string, unknown>;
    expect(parsed.couponCode).toBe("BEMVINDO10");
    expect(parsed.discountCents).toBeUndefined();
    expect(parsed.totalCents).toBeUndefined();
  });
});

describe("CRM leve — agregação de pedidos reais", () => {
  const now = new Date("2026-12-17T15:00:00Z");
  const order = (partial: Partial<CrmOrder>): CrmOrder => ({
    id: Math.random().toString(36).slice(2),
    customer_name: "João Silva",
    customer_contact: "(47) 99999-1234",
    status: "completed",
    total_cents: 5000,
    created_at: "2026-12-16T15:00:00Z",
    ...partial,
  });

  it("agrupa por telefone, ignora cancelado e anônimo, total/ticket só de concluídos", () => {
    const customers = summarizeCustomers(
      [
        order({}),
        order({ customer_contact: "47999991234", total_cents: 3000, created_at: "2026-12-10T15:00:00Z" }),
        order({ status: "cancelled", total_cents: 9999 }),
        order({ status: "received", total_cents: 2000, created_at: "2026-12-17T14:00:00Z" }),
        order({ customer_name: null, customer_contact: null }),
        order({ customer_name: "Maria", customer_contact: null, total_cents: 4000 }),
      ],
      30,
      now,
    );
    expect(customers).toHaveLength(2);
    const joao = customers.find((c) => c.name === "João Silva")!;
    expect(joao.orders).toBe(3);
    expect(joao.completedOrders).toBe(2);
    expect(joao.totalCents).toBe(8000);
    expect(joao.ticketCents).toBe(4000);
    expect(joao.segment).toBe("recorrente");
    const maria = customers.find((c) => c.name === "Maria")!;
    expect(maria.segment).toBe("novo");
    expect(maria.phone).toBeNull();
  });

  it("sumido pelo limiar editável vem primeiro; busca por nome/telefone e filtro", () => {
    const customers = summarizeCustomers(
      [
        order({ customer_name: "Antigo", customer_contact: "47988887777", created_at: "2026-10-01T15:00:00Z" }),
        order({}),
      ],
      30,
      now,
    );
    expect(customers[0].name).toBe("Antigo");
    expect(customers[0].segment).toBe("sumido");
    expect(filterCustomers(customers, "joao", "todos")).toHaveLength(1);
    expect(filterCustomers(customers, "8888", "todos")[0].name).toBe("Antigo");
    expect(filterCustomers(customers, "", "sumido")).toHaveLength(1);
    // Limiar maior reclassifica sem inventar dado.
    expect(summarizeCustomers([order({ created_at: "2026-10-01T15:00:00Z" })], 90, now)[0].segment).toBe("novo");
  });

  it("customerKey: telefone manda, nome é reserva, anônimo é null", () => {
    expect(customerKey("João", "(47) 99999-1234")).toBe("tel:47999991234");
    expect(customerKey("João  Silva", null)).toBe("nome:joao silva");
    expect(customerKey(null, null)).toBeNull();
    expect(customerKey("J", "123")).toBeNull();
  });

  it("WhatsApp assistido: modelo com {nome}, link wa.me com 55, inválido é null", () => {
    expect(renderWhatsappMessage("Olá, {nome}! Volta?", "João Silva")).toBe("Olá, João! Volta?");
    expect(renderWhatsappMessage("Olá, {nome}!", "Cliente sem nome")).toBe("Olá!");
    expect(whatsappLink("(47) 99999-1234", "Oi João")).toBe(
      "https://wa.me/5547999991234?text=Oi%20Jo%C3%A3o",
    );
    expect(whatsappLink("123", "Oi")).toBeNull();
    expect(whatsappLink(null, "Oi")).toBeNull();
  });
});

describe("exportação e fiação (estático)", () => {
  it("CSV de pedidos traz cupom e desconto negativo, total intacto", () => {
    const csv = ordersCsv([
      {
        id: "o1",
        status: "completed",
        fulfillment: "delivery",
        total_cents: 4500,
        discount_cents: 500,
        coupon_code: "BEMVINDO10",
        payment_method: "pix",
        short_code: "KG-TEST",
        created_at: "2026-12-17T15:00:00Z",
        items: [{ product_name: "X-Burger", quantity: 1, unit_price_cents: 5000, addons: [] }],
      },
    ]);
    expect(csv).toContain("Cupom;Desconto (R$);Total (R$)");
    expect(csv).toContain("BEMVINDO10;-5,00;45,00");
  });

  it("migration 0027: RLS, grants, RPC só service_role, anon sem cupom", () => {
    const sql = read("supabase/migrations/0027_crm_cupons.sql");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("force row level security");
    expect(sql).toContain("grant select, insert, update, delete on public.coupons to authenticated");
    expect(sql).toContain("grant execute on function public.claim_coupon(uuid, text, text, integer) to service_role");
    expect(sql).toContain("revoke all on function public.claim_coupon(uuid, text, text, integer) from anon");
    expect(sql).not.toMatch(/grant[^;]*on public\.coupons to anon/);
    expect(sql).toContain("for update");
    expect(sql).toContain("discount_cents");
  });

  it("pedido reserva cupom no servidor e nunca descarta desconto em silêncio", () => {
    const service = read("src/modules/orders/service.ts");
    expect(service).toContain("claimCoupon(");
    expect(service).toContain("total_cents: priced.subtotalCents - discountCents + priced.deliveryFeeCents");
    expect(service).toContain("Cupom indisponível no momento");
    expect(service).toContain("releaseCouponForOrder");
    const cart = read("src/modules/orders/components/OrderCart.tsx");
    expect(cart).toContain("/api/coupons/preview");
    expect(cart).toContain("couponCode: discountCents > 0");
  });

  it("tela Clientes no menu do back-office e grupo financeiro", () => {
    expect(read("src/lib/auth/roles.ts")).toContain('"/manager/customers", label: "Clientes"');
    expect(read("src/lib/manager/nav-groups.ts")).toContain('"/manager/customers"');
    const page = read("src/app/(manager)/manager/customers/page.tsx");
    expect(page).toContain("Chamar no WhatsApp");
    expect(page).toContain("Nada é disparado");
  });
});
