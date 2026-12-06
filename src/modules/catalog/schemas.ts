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

export const addonGroupSchema = z.object({
  tenant_id: tenantIdSchema,
  name: z.string().min(1).max(80),
  is_required: z.boolean().default(false),
  min_choices: z.number().int().min(0).default(0),
  max_choices: z.number().int().min(1).default(1),
}).refine((v) => v.max_choices >= v.min_choices, {
  message: "max_choices precisa ser maior ou igual a min_choices",
});

export const addonOptionSchema = z.object({
  tenant_id: tenantIdSchema,
  group_id: z.string().uuid(),
  name: z.string().min(1).max(80),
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
