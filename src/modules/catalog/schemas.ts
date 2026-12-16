import { z } from "zod";
import { tenantIdSchema } from "@/modules/tenancy/schemas";

export const categorySchema = z.object({
  tenant_id: tenantIdSchema,
  name: z.string().min(1).max(80),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
});

export const updateCategorySchema = categorySchema.extend({
  id: z.string().uuid("categoria invalida"),
});

export const productSchema = z.object({
  tenant_id: tenantIdSchema,
  category_id: z.string().uuid(),
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional().nullable(),
  price_cents: z.number().int().min(0).max(100_000_00),
  is_available: z.boolean().default(true),
  is_featured: z.boolean().default(false),
  sort_order: z.number().int().min(0).default(0),
});

export const updateProductSchema = productSchema.extend({
  id: z.string().uuid("produto invalido"),
});

const addonGroupBaseSchema = z.object({
  tenant_id: tenantIdSchema,
  name: z.string().trim().min(1, "De um nome ao grupo, ex.: Adicionais do lanche.").max(80),
  is_required: z.boolean().default(false),
  min_choices: z.number().int().min(0, "O minimo de escolhas nao pode ser negativo.").max(50).default(0),
  max_choices: z.number().int().min(1, "O maximo de escolhas precisa ser pelo menos 1.").max(50).default(1),
});

const minMaxRefine = {
  message: "O minimo de escolhas nao pode ser maior que o maximo. Ex.: minimo 0 e maximo 3, ou minimo 1 e maximo 1 para escolha unica obrigatoria.",
};

export const addonGroupSchema = addonGroupBaseSchema.refine(
  (v) => v.max_choices >= v.min_choices,
  minMaxRefine,
);

/** Edicao de grupo existente (2026-12-15): mesma regra min<=max. */
export const updateAddonGroupSchema = addonGroupBaseSchema
  .extend({ id: z.string().uuid("grupo de adicionais invalido") })
  .refine((v) => v.max_choices >= v.min_choices, minMaxRefine);

export const addonOptionSchema = z.object({
  tenant_id: tenantIdSchema,
  group_id: z.string().uuid(),
  name: z.string().trim().min(1, "De um nome a opcao, ex.: Bacon.").max(80),
  // Preco zero e legitimo (adicional gratis); a edicao corrige enganos.
  extra_price_cents: z.number().int().min(0),
  is_available: z.boolean().default(true),
});

/** Edicao de opcao: nao move de grupo, so nome/preco/disponibilidade. */
export const updateAddonOptionSchema = z.object({
  tenant_id: tenantIdSchema,
  id: z.string().uuid("opcao de adicional invalida"),
  name: z.string().trim().min(1, "De um nome a opcao, ex.: Bacon.").max(80),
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
