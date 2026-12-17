import { z } from "zod";
import { isValidCouponCode, normalizeCouponCode } from "./calc";

/** Cupom editado no Manager (0027). Valores em centavos/% inteiros. */
export const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, "O código precisa de pelo menos 3 caracteres.")
      .max(40)
      .transform(normalizeCouponCode)
      .refine(isValidCouponCode, "Use só letras, números, hífen ou underline no código."),
    description: z.string().trim().max(160).nullable(),
    kind: z.enum(["percent", "fixed"]),
    percentOff: z.number().int().min(1).max(100).nullable(),
    amountCents: z.number().int().min(1).max(1_000_000).nullable(),
    minSubtotalCents: z.number().int().min(0).max(10_000_000),
    startsAt: z.string().datetime().nullable(),
    endsAt: z.string().datetime().nullable(),
    maxUses: z.number().int().min(1).max(1_000_000).nullable(),
    maxUsesPerCustomer: z.number().int().min(1).max(1000).nullable(),
    isActive: z.boolean(),
  })
  .superRefine((input, ctx) => {
    if (input.kind === "percent" && input.percentOff === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe o percentual de desconto." });
    }
    if (input.kind === "fixed" && input.amountCents === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe o valor do desconto." });
    }
    if (input.startsAt && input.endsAt && input.endsAt <= input.startsAt) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "O fim da validade precisa ser depois do início." });
    }
  });

export const crmSettingsSchema = z.object({
  goneDays: z.number().int().min(1).max(365),
  whatsappTemplate: z.string().trim().min(1).max(1000),
});

/** Preview de cupom no checkout (cliente só manda código + contexto). */
export const couponPreviewSchema = z.object({
  tenantSlug: z.string().min(2).max(63),
  code: z.string().trim().min(1).max(40),
  subtotalCents: z.number().int().min(0).max(100_000_00),
  customerName: z.string().trim().max(80).nullable().optional(),
  customerPhone: z.string().trim().max(30).nullable().optional(),
});
