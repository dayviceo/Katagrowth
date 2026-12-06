import { z } from "zod";
import { tenantIdSchema } from "@/modules/tenancy/schemas";

export const subscriptionStatusSchema = z.enum([
  "PENDING_PAYMENT", "ACTIVE", "PAYMENT_OVERDUE", "GRACE_PERIOD", "SUSPENDED", "CANCELLED", "EXPIRED",
]);

/** Evento de webhook: idempotencia por provider + event_id externo (Fase 8). */
export const billingEventSchema = z.object({
  subscription_id: z.string().uuid(),
  provider: z.literal("asaas"),
  external_event_id: z.string().min(1).max(255),
  payload: z.record(z.unknown()),
});
export const createSubscriptionSchema = z.object({
  tenant_id: tenantIdSchema,
  plan_slug: z.enum(["start", "grow", "pro"]),
});
