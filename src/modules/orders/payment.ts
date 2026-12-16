/**
 * orders/payment — pagamento em um toque (lógica PURA).
 *
 * O atendente toca na forma EXATA que o cliente usou: Pix, Cartão de
 * Crédito, Cartão de Débito, Dinheiro ou Outros. Restrição real do
 * banco (check da migration 0016, sem migration nesta fase):
 * orders.payment_method aceita só 'pix' | 'cash' | 'card'. Então:
 * - crédito e débito gravam payment_method = 'card';
 * - 'other' NÃO vira mentira: payment_method fica como está
 *   (atual/null) e a escolha exata vai para a auditoria
 *   (order.payment_registered, after.method_exact) — ver actions.ts.
 * Sem cobrança online e sem desconto: não existe regra de desconto
 * no sistema, então nada é oferecido aqui.
 */
import { canCancelOrders, type MemberRole } from "@/lib/auth/roles";
import type { PaymentMethod } from "@/modules/orders/types";

/** Forma exata escolhida no toque (lista fechada, validada no servidor). */
export type ExactPaymentMethod = "pix" | "credit_card" | "debit_card" | "cash" | "other";

export const EXACT_PAYMENT_METHODS: readonly ExactPaymentMethod[] = [
  "pix",
  "credit_card",
  "debit_card",
  "cash",
  "other",
];

export const EXACT_PAYMENT_LABELS: Record<ExactPaymentMethod, string> = {
  pix: "Pix",
  credit_card: "Cartão de Crédito",
  debit_card: "Cartão de Débito",
  cash: "Dinheiro",
  other: "Outros",
};

export function isExactPaymentMethod(value: string): value is ExactPaymentMethod {
  return (EXACT_PAYMENT_METHODS as readonly string[]).includes(value);
}

/** Valor do formulário → método exato, ou null se fora da lista fechada. */
export function parseExactPaymentMethod(value: string): ExactPaymentMethod | null {
  return isExactPaymentMethod(value) ? value : null;
}

/**
 * Método exato → valor que o banco aceita. 'other' devolve null:
 * quem chama NÃO grava payment_method nesse caso (mantém o atual).
 */
export function coarsePaymentMethod(exact: ExactPaymentMethod): PaymentMethod | null {
  switch (exact) {
    case "pix":
      return "pix";
    case "cash":
      return "cash";
    case "credit_card":
    case "debit_card":
      return "card";
    case "other":
      return null;
  }
}

/**
 * Quem registra pagamento: dono/gerente/atendente — os mesmos papéis
 * que cancelam pedido (canCancelOrders). Garçom, entregador e cozinha
 * não veem o botão nem executam a action (trava também no servidor).
 */
export function canRegisterPayment(role: MemberRole): boolean {
  return canCancelOrders(role);
}
