/**
 * orders - tipos do FOOD ORDER (pedidos antes do Asaas, 2026-12-15).
 * Menu interativo estilo iFood para o restaurante: delivery, retirada
 * e presencial por QR de mesa. Pagamento apenas REGISTRADO (Pix,
 * dinheiro, cartao na entrega/mesa) — nenhum gateway nesta entrega.
 * Enum order_status: received -> accepted -> preparing -> ready ->
 * completed (+ cancelled). "ready" entra na migration 0020 (equipe e
 * operacao); preparing -> completed continua aceito para pedidos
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
  completed: "Concluido / entregue",
  cancelled: "Cancelado",
};

export const FULFILLMENT_LABELS: Record<Fulfillment, string> = {
  table: "Mesa (presencial)",
  delivery: "Delivery",
  pickup: "Retirada no balcao",
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: "Pix",
  cash: "Dinheiro",
  card: "Cartao na entrega/mesa",
};

/** Configuracao de pedidos do restaurante (tenant_settings.menu_options.orders). */
export interface OrderSettings {
  accepting: boolean;
  deliveryFeeCents: number;
  minOrderCents: number;
  etaMinutes: number | null;
}

export const DEFAULT_ORDER_SETTINGS: OrderSettings = {
  accepting: true,
  deliveryFeeCents: 0,
  minOrderCents: 0,
  etaMinutes: null,
};

/** Item como o CLIENTE envia: so ids, quantidade e observacao.
 * Preco NUNCA vem do cliente — o servidor le do banco. */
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
  /** Mesa escolhida manualmente no checkout (sem QR): conferir no salao. */
  tableId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  addressReference: string | null;
  paymentMethod: PaymentMethod;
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

/** Item precificado pelo servidor, com snapshot de nome/preco. */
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
  payment_method: PaymentMethod | null;
  status: OrderStatus;
  subtotal_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  notes: string | null;
  /** Avaliacao do cliente (0019): 1-5, uma vez, apos concluir. */
  rating: number | null;
  rating_comment: string | null;
  rated_at: string | null;
  /** Cancelamento (0019): motivo opcional e quem cancelou. */
  cancel_reason: string | null;
  cancelled_by: "customer" | "restaurant" | null;
  cancelled_at: string | null;
  /** Como a mesa foi escolhida (0020): QR validado ou manual. */
  table_selection: "qr" | "manual" | null;
  /** Garcom/entregador responsavel (0020), atribuido ao ficar pronto. */
  assigned_member_id: string | null;
  assigned_at: string | null;
  /** Quando o garcom/entregador clicou "indo levar/entregar" (0020). */
  delivery_started_at: string | null;
  /** Aceite da atribuicao (0021): apitando ate aceitar/recusar/vencer. */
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

export interface OrderWithItems extends OrderRecord {
  items: OrderItemRecord[];
  /** Preenchidos so no acompanhamento do cliente (link de volta). */
  tenant_slug?: string | null;
  tenant_name?: string | null;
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
