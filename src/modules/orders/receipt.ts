/**
 * orders/receipt — cupom térmico (lógica PURA).
 *
 * Larguras reais de impressora térmica: 58mm e 80mm. O cupom é só
 * leitura do pedido já visível no painel — qualquer papel pode
 * imprimir (garçom na mesa, entregador na entrega, cozinha no
 * balcão). Telefone do cliente NUNCA entra no cupom: papel circula,
 * é fotografado e descartado; o nome basta para identificar.
 */
import type { Fulfillment, OrderItemRecord, PaymentMethod } from "@/modules/orders/types";

export type ReceiptWidthMm = 58 | 80;

export const RECEIPT_WIDTHS_MM: readonly ReceiptWidthMm[] = [58, 80];

/** Padrão: 80mm (a mais comum em balcão); 58mm é a portátil. */
export const DEFAULT_RECEIPT_WIDTH_MM: ReceiptWidthMm = 80;

/** Valor qualquer → largura válida do cupom (padrão quando inválido). */
export function receiptWidthMm(value: unknown): ReceiptWidthMm {
  return value === 58 || value === "58" ? 58 : DEFAULT_RECEIPT_WIDTH_MM;
}

/** Rótulo curto do pagamento registrado para caber no papel. */
export function receiptPaymentLabel(method: PaymentMethod | null): string {
  switch (method) {
    case "pix":
      return "Pix";
    case "cash":
      return "Dinheiro";
    case "card":
      return "Cartão";
    case null:
      return "Não registrado";
  }
}

/** Destino curto do cupom: MESA 5 / DELIVERY / RETIRADA. */
export function receiptChannelLabel(order: {
  fulfillment: Fulfillment;
  table_number?: number | null;
}): string {
  if (order.fulfillment === "table") return `MESA ${order.table_number ?? "?"}`;
  if (order.fulfillment === "delivery") return "DELIVERY";
  return "RETIRADA NO BALCÃO";
}

/** Total da linha do item: (unitário + adicionais) × quantidade. */
export function receiptItemLineTotalCents(
  item: Pick<OrderItemRecord, "quantity" | "unit_price_cents" | "addons">,
): number {
  const addonsCents = item.addons.reduce((sum, addon) => sum + addon.price_cents, 0);
  return (item.unit_price_cents + addonsCents) * item.quantity;
}
