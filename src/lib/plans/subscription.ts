/** Maquina de estados da assinatura (Fase 1, Apendice A) + D3. */
export type SubscriptionStatus =
  | "PENDING_PAYMENT" | "ACTIVE" | "PAYMENT_OVERDUE" | "GRACE_PERIOD" | "SUSPENDED" | "CANCELLED" | "EXPIRED";

/** Rótulos exibidos (a chave interna nunca aparece na tela). */
export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  PENDING_PAYMENT: "Aguardando pagamento",
  ACTIVE: "Ativa",
  PAYMENT_OVERDUE: "Pagamento vencido",
  GRACE_PERIOD: "Período de tolerância",
  SUSPENDED: "Suspensa",
  CANCELLED: "Cancelada",
  EXPIRED: "Encerrada",
};
export function subscriptionStatusLabel(status: string): string {
  return SUBSCRIPTION_STATUS_LABELS[status as SubscriptionStatus] ?? "Situação registrada";
}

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

/** Menu sai do ar / Manager fica só leitura nestes estados. */
export function isTenantSuspendedForPublic(status: SubscriptionStatus): boolean {
  return status === "SUSPENDED" || status === "EXPIRED";
}
