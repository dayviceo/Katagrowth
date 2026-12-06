import { z } from "zod";
export const tenantIdSchema = z.string().uuid("tenant_id invalido");
export const slugSchema = z.string().min(2).max(63).regex(/^[a-z0-9][a-z0-9-]*$/, "slug invalido");
export const createTenantSchema = z.object({
  name: z.string().min(2).max(120),
  slug: slugSchema,
});
export const tenantStatusSchema = z.enum(["trial", "active", "suspended", "cancelled"]);
export const updateTenantStatusSchema = z.object({
  id: z.string().uuid("tenant invalido"),
  status: tenantStatusSchema,
});
export const tenantDomainSchema = z.object({
  tenant_id: tenantIdSchema,
  domain: z.string().min(3).max(253),
  type: z.enum(["subdomain", "custom", "alternate"]),
});
