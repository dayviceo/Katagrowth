import { z } from "zod";
/**
 * orders - validacao de entrada no backend (Zod).
 * O cliente envia SOMENTE ids/quantidades/textos: qualquer campo de
 * preço enviado e descartado pelo schema (strip) e o servidor precifica
 * a partir do banco. Limites saos contra abuso e duplo toque.
 */

export const tenantIdSchema = z.string().uuid("tenant_id inválido");
export const slugSchema = z.string().min(2).max(63).regex(/^[a-z0-9][a-z0-9-]*$/, "slug inválido");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v.length > 0 ? v : null))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const cartItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(50),
  note: optionalText(200),
  addonOptionIds: z.array(z.string().uuid()).max(30).default([]),
});

export const createOrderSchema = z
  .object({
    tenantSlug: slugSchema,
    fulfillment: z.enum(["table", "delivery", "pickup"]),
    qrToken: optionalText(128),
    tableId: z.string().uuid().nullable().optional().transform((v) => v ?? null),
    customerName: optionalText(80),
    customerPhone: optionalText(30),
    deliveryAddress: optionalText(300),
    addressReference: optionalText(200),
    paymentMethod: z.enum(["pix", "cash", "card"]),
    notes: optionalText(300),
    idempotencyKey: z.string().trim().min(8).max(80),
    items: z.array(cartItemSchema).min(1).max(50),
  })
  .superRefine((input, ctx) => {
    if (input.fulfillment === "table" && !input.qrToken && !input.tableId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pedido de mesa exige o QR Code da mesa ou escolher a mesa na lista.",
      });
    }
    if (input.fulfillment === "delivery") {
      if (!input.customerName) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe seu nome para delivery." });
      }
      if (!input.customerPhone || input.customerPhone.replace(/\D/g, "").length < 10) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe um telefone/WhatsApp válido." });
      }
      if (!input.deliveryAddress || input.deliveryAddress.length < 8) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe o endereço completo de entrega." });
      }
    }
    if (input.fulfillment === "pickup" && !input.customerName) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe seu nome para retirada." });
    }
    const totalUnits = input.items.reduce((n, i) => n + i.quantity, 0);
    if (totalUnits > 200) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Pedido grande demais. Fale com o restaurante." });
    }
  });

export type CreateOrderPayload = z.infer<typeof createOrderSchema>;

/** Configuração de pedidos editada no Manager (valores em centavos). */
export const orderSettingsSchema = z.object({
  accepting: z.boolean(),
  deliveryFeeCents: z.number().int().min(0).max(100_000),
  minOrderCents: z.number().int().min(0).max(1_000_000),
  etaMinutes: z.number().int().min(1).max(600).nullable(),
});

/** Cancelamento pelo cliente (token do acompanhamento). Motivo opcional. */
export const cancelOrderSchema = z.object({
  reason: optionalText(200),
});

/** Avaliação do cliente: 1-5 estrelas, comentario opcional, uma vez. */
export const rateOrderSchema = z.object({
  rating: z
    .number()
    .int("Avaliação inválida.")
    .min(1, "Escolha de 1 a 5 estrelas.")
    .max(5, "Escolha de 1 a 5 estrelas."),
  comment: optionalText(500),
});

/** Relato de problema do cliente no acompanhamento (token). */
export const reportIssueSchema = z.object({
  category: z.enum(["missing_item", "wrong_item", "cold", "other"]),
  message: optionalText(500),
});
