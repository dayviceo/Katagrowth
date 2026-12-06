import { z } from "zod";
import { tenantIdSchema } from "@/modules/tenancy/schemas";

export const categorySchema = z.object({
  tenant_id: tenantIdSchema,
  name: z.string().min(1).max(80),
  sort_order: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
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

export const addonOptionSchema = z.object({
  tenant_id: tenantIdSchema,
  group_id: z.string().uuid(),
  name: z.string().min(1).max(80),
  extra_price_cents: z.number().int().min(0),
  is_available: z.boolean().default(true),
});
export type ProductInput = z.infer<typeof productSchema>;
