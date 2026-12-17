/**
 * orders - tipos do FOOD ORDER (pedidos antes do Asaas, 2026-12-15).
 * Menu interativo estilo iFood para o restaurante: delivery, retirada
 * e presencial por QR de mesa. Pagamento apenas REGISTRADO (Pix,
 * dinheiro, cartao na entrega/mesa) — nenhum gateway nesta entrega.
 * Enum order_status: received -> accepted -> preparing -> ready ->
 * completed (+ cancelled). "ready" entra na migration 0020 (equipe e
 * operação); preparing -> completed continua aceito para pedidos
 * antigos e conclusao direta pelo dono/atendente.
 */

export type OrderStatus = "received" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
export type Fulfillment = "table" | "delivery" | "pickup";
export type PaymentMethod = "pix" | "cash" | "card";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  received: "Recebido",
  accepted: "Aceito",
  preparing: "Preparando",
  ready: "Pronto",
  completed: "Concluído / entregue",
  cancelled: "Cancelado",
};

export const FULFILLMENT_LABELS: Record<Fulfillment, string> = {
  table: "Mesa (presencial)",
  delivery: "Delivery",
  pickup: "Retirada no balcão",
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: "Pix",
  cash: "Dinheiro",
  card: "Cartão na entrega/mesa",
};

/** Configuração de pedidos do restaurante (tenant_settings.menu_options.orders). */
export interface OrderSettings {
  accepting: boolean;
  deliveryFeeCents: number;
  minOrderCents: number;
  etaMinutes: number | null;
  /** Sem zona casando (0026): taxa padrão ou bloquear o delivery. */
  deliveryFallback: "default_fee" | "block";
  /** Coordenada do restaurante p/ raio/mapa (0026); null = não cadastrada. */
  originLatitude: number | null;
  originLongitude: number | null;
}

export const DEFAULT_ORDER_SETTINGS: OrderSettings = {
  accepting: true,
  deliveryFeeCents: 0,
  minOrderCents: 0,
  etaMinutes: null,
  deliveryFallback: "default_fee",
  originLatitude: null,
  originLongitude: null,
};

/** Item como o CLIENTE envia: só ids, quantidade e observação.
 * Preço NUNCA vem do cliente — o servidor le do banco. */
export interface CartItemInput {
  productId: string;
  quantity: number;
  note: string | null;
  addonOptionIds: string[];
}

export interface CreateOrderInput {
  tenantSlug: string;
  fulfillment: Fulfillment;
  qrToken: string | null;
  /** Mesa escolhida manualmente no checkout (sem QR): conferir no salão. */
  tableId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  addressReference: string | null;
  /** Endereço estruturado do delivery (0026); servidor compõe o texto. */
  deliveryCep: string | null;
  deliveryStreet: string | null;
  deliveryNumber: string | null;
  deliveryDistrict: string | null;
  deliveryComplement: string | null;
  deliveryCity: string | null;
  deliveryUf: string | null;
  paymentMethod: PaymentMethod;
  /** Código do cupom (0027): cliente manda só o código; desconto é do servidor. */
  couponCode: string | null;
  notes: string | null;
  idempotencyKey: string;
  items: CartItemInput[];
}

export interface CatalogProductRow {
  id: string;
  tenant_id: string;
  name: string;
  price_cents: number;
  is_available: boolean;
  deleted_at: string | null;
}

export interface CatalogAddonGroupRow {
  id: string;
  tenant_id: string;
  name: string;
  is_required: boolean;
  min_choices: number;
  max_choices: number;
  deleted_at: string | null;
}

export interface CatalogAddonOptionRow {
  id: string;
  tenant_id: string;
  group_id: string;
  name: string;
  extra_price_cents: number;
  is_available: boolean;
  deleted_at: string | null;
}

/** Item precificado pelo servidor, com snapshot de nome/preço. */
export interface PricedOrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
  note: string | null;
  addons: { optionId: string; name: string; priceCents: number }[];
  lineTotalCents: number;
}

export interface PricedOrder {
  items: PricedOrderItem[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
}

export interface OrderRecord {
  id: string;
  tenant_id: string;
  table_id: string | null;
  table_number: number | null;
  fulfillment: Fulfillment;
  customer_name: string | null;
  customer_contact: string | null;
  delivery_address: string | null;
  address_reference: string | null;
  /** Zona/endereço estruturado/coordenada (0026). Lat/lng só equipe. */
  delivery_zone_id: string | null;
  delivery_zone_name: string | null;
  delivery_eta_minutes: number | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  delivery_cep: string | null;
  delivery_street: string | null;
  delivery_number: string | null;
  delivery_district: string | null;
  delivery_complement: string | null;
  delivery_city: string | null;
  delivery_uf: string | null;
  payment_method: PaymentMethod | null;
  status: OrderStatus;
  subtotal_cents: number;
  delivery_fee_cents: number;
  /** Cupom aplicado (0027): snapshot do código + desconto do servidor. */
  coupon_id: string | null;
  coupon_code: string | null;
  discount_cents: number;
  total_cents: number;
  notes: string | null;
  /** Avaliação do cliente (0019): 1-5, uma vez, após concluir. */
  rating: number | null;
  rating_comment: string | null;
  rated_at: string | null;
  /** Cancelamento (0019): motivo opcional e quem cancelou. */
  cancel_reason: string | null;
  cancelled_by: "customer" | "restaurant" | null;
  cancelled_at: string | null;
  /** Como a mesa foi escolhida (0020): QR validado ou manual. */
  table_selection: "qr" | "manual" | null;
  /** Garçom/entregador responsável (0020), atribuído ao ficar pronto. */
  assigned_member_id: string | null;
  assigned_at: string | null;
  /** Quando o garçom/entregador clicou "indo levar/entregar" (0020). */
  delivery_started_at: string | null;
  /** Aceite da atribuição (0021): apitando até aceitar/recusar/vencer. */
  assignment_state: "awaiting_accept" | "accepted" | null;
  assignment_deadline_at: string | null;
  assignment_declined_member_ids: string[];
  short_code: string | null;
  public_token: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItemRecord {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string | null;
  quantity: number;
  unit_price_cents: number;
  note: string | null;
  addons: {
    id: string;
    addon_option_id: string | null;
    addon_name: string | null;
    price_cents: number;
  }[];
}

/** Relato de problema do cliente (faltou item, veio errado...). */
export type OrderIssueCategory = "missing_item" | "wrong_item" | "cold" | "other";

export interface OrderIssue {
  category: OrderIssueCategory;
  message: string | null;
  /** ISO de quando o cliente enviou (auditoria order.issue_reported). */
  reported_at: string;
}

export interface OrderWithItems extends OrderRecord {
  items: OrderItemRecord[];
  /** Preenchidos só no acompanhamento do cliente (link de volta). */
  tenant_slug?: string | null;
  tenant_name?: string | null;
  /** Último relato de problema do cliente, se houver. */
  issue?: OrderIssue | null;
}

/** Linha de "pedir de novo": precos ATUAIS do banco, nunca snapshot. */
export interface ReorderLine {
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  note: string | null;
  addons: { id: string; name: string; priceCents: number }[];
}
