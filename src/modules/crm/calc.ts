/**
 * crm/calc - lógica pura de cupons + CRM leve (0027, 2026-12-17).
 * Cupom: desconto SEMPRE calculado no servidor (preview aqui é a
 * mesma regra da RPC claim_coupon; a reserva transacional é quem
 * decide). CRM: clientes agregados de pedidos REAIS — sem telefone
 * nem nome, o pedido não vira "cliente" inventado.
 */

export type CouponKind = "percent" | "fixed";

export interface Coupon {
  id: string;
  tenant_id: string;
  code: string;
  description: string | null;
  kind: CouponKind;
  percent_off: number | null;
  amount_cents: number | null;
  min_subtotal_cents: number;
  starts_at: string | null;
  ends_at: string | null;
  max_uses: number | null;
  max_uses_per_customer: number | null;
  is_active: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Código normalizado: maiúsculas, sem espaços nas pontas. */
export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function isValidCouponCode(code: string): boolean {
  return /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code);
}

/** Desconto sobre o SUBTOTAL (taxa de entrega nunca entra). */
export function couponDiscountCents(
  coupon: Pick<Coupon, "kind" | "percent_off" | "amount_cents">,
  subtotalCents: number,
): number {
  if (subtotalCents <= 0) return 0;
  const raw =
    coupon.kind === "percent"
      ? Math.floor((subtotalCents * (coupon.percent_off ?? 0)) / 100)
      : (coupon.amount_cents ?? 0);
  return Math.max(0, Math.min(raw, subtotalCents));
}

export interface CouponCheck {
  ok: boolean;
  discountCents: number;
  error: string | null;
}

/**
 * Validação de preview (mesmas mensagens da RPC). `uses` e
 * `customerUses` são contagens do momento — a palavra final é da
 * reserva transacional no fechamento do pedido.
 */
export function checkCoupon(
  coupon: Coupon | null,
  input: { subtotalCents: number; customerKey: string | null; uses: number; customerUses: number },
  now: Date = new Date(),
): CouponCheck {
  const fail = (error: string): CouponCheck => ({ ok: false, discountCents: 0, error });
  if (!coupon || coupon.deleted_at || !coupon.is_active) {
    return fail("Cupom inválido ou inativo. Confira o código.");
  }
  if (coupon.starts_at && now < new Date(coupon.starts_at)) {
    return fail("Este cupom ainda não começou a valer.");
  }
  if (coupon.ends_at && now > new Date(coupon.ends_at)) {
    return fail("Este cupom já venceu.");
  }
  if (input.subtotalCents < coupon.min_subtotal_cents) {
    const min = (coupon.min_subtotal_cents / 100).toFixed(2).replace(".", ",");
    return fail(`Este cupom vale para pedidos a partir de R$ ${min}.`);
  }
  if (coupon.max_uses !== null && input.uses >= coupon.max_uses) {
    return fail("Este cupom já atingiu o limite de usos.");
  }
  if (coupon.max_uses_per_customer !== null) {
    if (!input.customerKey) return fail("Informe seu nome e telefone para usar este cupom.");
    if (input.customerUses >= coupon.max_uses_per_customer) {
      return fail("Você já usou este cupom o número máximo de vezes.");
    }
  }
  return { ok: true, discountCents: couponDiscountCents(coupon, input.subtotalCents), error: null };
}

/** Remove acentos/caixa p/ comparar nomes e buscar. */
export function normalizePersonText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function phoneDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

/**
 * Identidade do cliente p/ limite por pessoa e CRM: telefone (só
 * dígitos, com DDD) manda; sem telefone, nome normalizado; sem os
 * dois, null (pedido de mesa anônimo não vira cliente).
 */
export function customerKey(name: string | null, phone: string | null): string | null {
  const digits = phoneDigits(phone);
  if (digits.length >= 10) return `tel:${digits}`;
  const normalized = name ? normalizePersonText(name) : "";
  if (normalized.length >= 2) return `nome:${normalized}`;
  return null;
}

/* ---------------- CRM leve ---------------- */

export interface CrmOrder {
  id: string;
  customer_name: string | null;
  customer_contact: string | null;
  status: string;
  total_cents: number;
  created_at: string;
}

export type CustomerSegment = "novo" | "recorrente" | "sumido";

export const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  novo: "Novo",
  recorrente: "Recorrente",
  sumido: "Sumido",
};

export interface CrmCustomer {
  key: string;
  name: string;
  phone: string | null;
  orders: number;
  completedOrders: number;
  totalCents: number;
  ticketCents: number;
  firstOrderAt: string;
  lastOrderAt: string;
  daysSinceLast: number;
  segment: CustomerSegment;
}

/**
 * Agrega clientes de pedidos reais. Cancelados não contam como
 * compra (nem no total nem na recorrência); total/ticket só de
 * concluídos. Segmento: sumido = último pedido há mais de
 * `goneDays` dias; recorrente = 2+ pedidos não cancelados; senão novo.
 */
export function summarizeCustomers(
  orders: CrmOrder[],
  goneDays: number,
  now: Date = new Date(),
): CrmCustomer[] {
  const byKey = new Map<string, CrmCustomer & { nameAt: string }>();
  for (const order of orders) {
    if (order.status === "cancelled") continue;
    const key = customerKey(order.customer_name, order.customer_contact);
    if (!key) continue;
    const existing = byKey.get(key);
    const completed = order.status === "completed";
    if (!existing) {
      byKey.set(key, {
        key,
        name: order.customer_name?.trim() || "Cliente sem nome",
        phone: phoneDigits(order.customer_contact).length >= 10 ? order.customer_contact : null,
        orders: 1,
        completedOrders: completed ? 1 : 0,
        totalCents: completed ? order.total_cents : 0,
        ticketCents: 0,
        firstOrderAt: order.created_at,
        lastOrderAt: order.created_at,
        daysSinceLast: 0,
        segment: "novo",
        nameAt: order.created_at,
      });
      continue;
    }
    existing.orders += 1;
    if (completed) {
      existing.completedOrders += 1;
      existing.totalCents += order.total_cents;
    }
    if (order.created_at < existing.firstOrderAt) existing.firstOrderAt = order.created_at;
    if (order.created_at > existing.lastOrderAt) existing.lastOrderAt = order.created_at;
    // Nome/telefone exibidos: os do pedido mais recente que os tenha.
    if (order.created_at >= existing.nameAt) {
      if (order.customer_name?.trim()) existing.name = order.customer_name.trim();
      if (phoneDigits(order.customer_contact).length >= 10) existing.phone = order.customer_contact;
      existing.nameAt = order.created_at;
    }
  }
  const customers = [...byKey.values()].map(({ nameAt: _nameAt, ...c }) => {
    const days = Math.floor((now.getTime() - Date.parse(c.lastOrderAt)) / 86_400_000);
    return {
      ...c,
      ticketCents: c.completedOrders > 0 ? Math.round(c.totalCents / c.completedOrders) : 0,
      daysSinceLast: Math.max(0, days),
      segment: (days > goneDays ? "sumido" : c.orders >= 2 ? "recorrente" : "novo") as CustomerSegment,
    };
  });
  // Sumidos primeiro (reativação), depois quem mais comprou.
  const rank: Record<CustomerSegment, number> = { sumido: 0, recorrente: 1, novo: 2 };
  return customers.sort(
    (a, b) => rank[a.segment] - rank[b.segment] || b.totalCents - a.totalCents || b.lastOrderAt.localeCompare(a.lastOrderAt),
  );
}

export function filterCustomers(customers: CrmCustomer[], query: string, segment: string): CrmCustomer[] {
  const q = normalizePersonText(query);
  const qDigits = phoneDigits(query);
  return customers.filter((c) => {
    if (segment && segment !== "todos" && c.segment !== segment) return false;
    if (!q) return true;
    return (
      normalizePersonText(c.name).includes(q) ||
      (qDigits.length >= 3 && phoneDigits(c.phone).includes(qDigits))
    );
  });
}

export const DEFAULT_WHATSAPP_TEMPLATE =
  "Olá, {nome}! Sentimos sua falta por aqui. Que tal pedir de novo hoje?";

/** Primeiro nome p/ a mensagem; sem nome real, saudação neutra. */
export function renderWhatsappMessage(template: string, customerName: string): string {
  const first = customerName.trim().split(/\s+/)[0] ?? "";
  const name = first && normalizePersonText(first) !== "cliente" ? first : "";
  return template
    .replaceAll("{nome}", name)
    .replace(/,\s*([!?.])/g, "$1")
    .replace(/\s+([!,.?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Link wa.me assistido: quem envia é o dono, no WhatsApp dele.
 * Telefone BR sem código do país ganha 55; inválido = null.
 */
export function whatsappLink(phone: string | null, message: string): string | null {
  let digits = phoneDigits(phone);
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (digits.length < 12 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
