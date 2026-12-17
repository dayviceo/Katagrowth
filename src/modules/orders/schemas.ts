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
    deliveryCep: optionalText(9),
    deliveryStreet: optionalText(160),
    deliveryNumber: optionalText(20),
    deliveryDistrict: optionalText(80),
    deliveryComplement: optionalText(120),
    deliveryCity: optionalText(80),
    deliveryUf: optionalText(2),
    paymentMethod: z.enum(["pix", "cash", "card"]),
    couponCode: optionalText(40),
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
      const structured =
        !!input.deliveryStreet && !!input.deliveryNumber && !!input.deliveryDistrict;
      if (!structured && (!input.deliveryAddress || input.deliveryAddress.length < 8)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Informe rua, número e bairro para a entrega.",
        });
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
export const orderSettingsSchema = z
  .object({
    accepting: z.boolean(),
    deliveryFeeCents: z.number().int().min(0).max(100_000),
    minOrderCents: z.number().int().min(0).max(1_000_000),
    etaMinutes: z.number().int().min(1).max(600).nullable(),
    deliveryFallback: z.enum(["default_fee", "block"]).default("default_fee"),
    originLatitude: z.number().min(-90).max(90).nullable().default(null),
    originLongitude: z.number().min(-180).max(180).nullable().default(null),
  })
  .superRefine((input, ctx) => {
    if ((input.originLatitude === null) !== (input.originLongitude === null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe latitude e longitude do restaurante juntas, ou deixe as duas vazias.",
      });
    }
  });

/** Zona de entrega editada no Manager (0026). */
export const deliveryZoneSchema = z
  .object({
    name: z.string().trim().min(1, "Dê um nome à zona.").max(80),
    neighborhoods: z.array(z.string().trim().min(1).max(80)).max(100),
    radiusKm: z.number().positive().max(200).nullable(),
    feeCents: z.number().int().min(0).max(100_000),
    minOrderCents: z.number().int().min(0).max(1_000_000),
    etaMinutes: z.number().int().min(1).max(600).nullable(),
    isActive: z.boolean(),
    sortOrder: z.number().int().min(0).max(10_000),
  })
  .superRefine((input, ctx) => {
    if (input.neighborhoods.length === 0 && input.radiusKm === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe ao menos um bairro ou um raio em km para a zona.",
      });
    }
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
