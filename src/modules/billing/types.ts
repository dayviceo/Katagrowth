/** billing - tipos. Assinaturas, cobrancas e eventos de billing (webhook so na Fase 8). */
import type { SubscriptionStatus } from "@/lib/plans/subscription";

export interface TenantRef { tenant_id: string }

export interface Plan {
  id: string;
  slug: string;
  name: string;
  price_cents: number;
}

export interface Subscription {
  id: string;
  tenant_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  starts_at: string | null;
  next_billing_at: string | null;
  external_id: string | null;
  created_at: string;
  /** Nome do plano (join), quando carregado junto. */
  plan_name?: string | null;
  /** Nome do tenant (join em codigo), quando carregado junto. */
  tenant_name?: string | null;
}

export interface BillingEvent {
  id: string;
  subscription_id: string;
  tenant_id: string | null;
  provider: string;
  external_event_id: string;
  processed_at: string | null;
  created_at: string;
}
