import { z } from "zod";
import { tenantIdSchema } from "@/modules/tenancy/schemas";

export const categorySchema = z.object({
  tenant_id: tenantIdSchema,
  name: z.string().min(1).max(80),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
});

export const updateCategorySchema = categorySchema.extend({
  id: z.string().uuid("categoria inválida"),
});

export const productSchema = z.object({
  tenant_id: tenantIdSchema,
  category_id: z.string().uuid(),
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional().nullable(),
  price_cents: z.number().int().min(0).max(100_000_00),
  cost_cents: z.number().int().min(0).max(100_000_00).nullable().optional(),
  is_available: z.boolean().default(true),
  is_featured: z.boolean().default(false),
  sort_order: z.number().int().min(0).default(0),
});

export const updateProductSchema = productSchema.extend({
  id: z.string().uuid("produto inválido"),
});

const addonGroupBaseSchema = z.object({
  tenant_id: tenantIdSchema,
  name: z.string().trim().min(1, "De um nome ao grupo, ex.: Adicionais do lanche.").max(80),
  is_required: z.boolean().default(false),
  min_choices: z.number().int().min(0, "O mínimo de escolhas não pode ser negativo.").max(50).default(0),
  max_choices: z.number().int().min(1, "O máximo de escolhas precisa ser pelo menos 1.").max(50).default(1),
});

const minMaxRefine = {
  message: "O mínimo de escolhas não pode ser maior que o máximo. Ex.: mínimo 0 e máximo 3, ou mínimo 1 e máximo 1 para escolha única obrigatória.",
};

export const addonGroupSchema = addonGroupBaseSchema.refine(
  (v) => v.max_choices >= v.min_choices,
  minMaxRefine,
);

/** Edicao de grupo existente (2026-12-15): mesma regra min<=max. */
export const updateAddonGroupSchema = addonGroupBaseSchema
  .extend({ id: z.string().uuid("grupo de adicionais inválido") })
  .refine((v) => v.max_choices >= v.min_choices, minMaxRefine);

export const addonOptionSchema = z.object({
  tenant_id: tenantIdSchema,
  group_id: z.string().uuid(),
  name: z.string().trim().min(1, "De um nome a opção, ex.: Bacon.").max(80),
  // Preço zero e legitimo (adicional grátis); a edicao corrige enganos.
  extra_price_cents: z.number().int().min(0),
  is_available: z.boolean().default(true),
});

/** Edicao de opção: não move de grupo, só nome/preço/disponibilidade. */
export const updateAddonOptionSchema = z.object({
  tenant_id: tenantIdSchema,
  id: z.string().uuid("opção de adicional inválida"),
  name: z.string().trim().min(1, "De um nome a opção, ex.: Bacon.").max(80),
  extra_price_cents: z.number().int().min(0),
  is_available: z.boolean().default(true),
});

export const linkAddonGroupSchema = z.object({
  tenant_id: tenantIdSchema,
  product_id: z.string().uuid(),
  group_id: z.string().uuid(),
});

export const productImageSchema = z.object({
  tenant_id: tenantIdSchema,
  product_id: z.string().uuid(),
  storage_path: z.string().min(1).max(500),
  sort_order: z.number().int().min(0).default(0),
});

export type ProductInput = z.infer<typeof productSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type AddonGroupInput = z.infer<typeof addonGroupSchema>;
