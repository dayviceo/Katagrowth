/** Maquina de estados da assinatura (Fase 1, Apendice A) + D3. */
export type SubscriptionStatus =
  | "PENDING_PAYMENT" | "ACTIVE" | "PAYMENT_OVERDUE" | "GRACE_PERIOD" | "SUSPENDED" | "CANCELLED" | "EXPIRED";

export const TOLERANCE_DAYS = 5; // D3
export const GRACE_DAYS = 10; // D3
export const FREE_TRIAL_DAYS = 0; // D3: sem trial gratuito

export const SUBSCRIPTION_TRANSITIONS: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  PENDING_PAYMENT: ["ACTIVE", "CANCELLED", "EXPIRED"],
  ACTIVE: ["PAYMENT_OVERDUE", "CANCELLED"],
  PAYMENT_OVERDUE: ["GRACE_PERIOD", "ACTIVE", "CANCELLED"],
  GRACE_PERIOD: ["SUSPENDED", "ACTIVE", "CANCELLED"],
  SUSPENDED: ["ACTIVE", "EXPIRED", "CANCELLED"],
  CANCELLED: [],
  EXPIRED: [],
};

export function canTransition(from: SubscriptionStatus, to: SubscriptionStatus): boolean {
  return SUBSCRIPTION_TRANSITIONS[from].includes(to);
}

/** Menu sai do ar / Manager fica so leitura nestes estados. */
export function isTenantSuspendedForPublic(status: SubscriptionStatus): boolean {
  return status === "SUSPENDED" || status === "EXPIRED";
}
