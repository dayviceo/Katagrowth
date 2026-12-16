/**
 * team - atribuicao automatica JUSTA (logica pura, testavel).
 * Quando um pedido fica PRONTO, o sistema escolhe quem leva:
 * mesa -> garcom, delivery -> entregador, retirada -> ninguem.
 * Candidatos: funcao certa, vinculo ativo, DISPONIVEL e abaixo do
 * limite de entregas simultaneas. Entre eles: quem tem MENOS entregas
 * ativas; empate: quem esta ha mais tempo sem receber (last_assigned_at
 * mais antigo, nunca recebeu primeiro); depois, cadastro mais antigo.
 * Nao e aleatorio puro: com 5 garcons livres, os pedidos rodam entre
 * eles. Ocupado/offline/desativado/pendente NUNCA recebe automatico.
 * Segundo pedido simultaneo: so entra automatico se a pessoa ainda
 * estiver disponivel (nao saiu) e abaixo do limite (config 2); quem ja
 * saiu (ocupado) pode ACEITAR manualmente um segundo na propria tela.
 */
import type { MemberRole } from "@/lib/auth/roles";
import type { Fulfillment } from "@/modules/orders/types";
import { deliveryRoleFor, type MemberAvailability, type MemberStatus } from "@/modules/team/types";

export interface AssignmentCandidate {
  id: string;
  tenant_id: string;
  role: MemberRole;
  status: MemberStatus;
  availability: MemberAvailability;
  last_assigned_at: string | null;
  created_at: string;
  /** Pedidos prontos atribuidos e ainda nao concluidos. */
  activeDeliveries: number;
}

export function isEligibleForAutoAssign(
  candidate: AssignmentCandidate,
  tenantId: string,
  role: "waiter" | "courier",
  maxSimultaneous: number,
): boolean {
  return (
    candidate.tenant_id === tenantId &&
    candidate.role === role &&
    candidate.status === "active" &&
    candidate.availability === "available" &&
    candidate.activeDeliveries < maxSimultaneous
  );
}

/** Escolhe o proximo da fila justa, ou null se ninguem disponivel. */
export function pickAssignee(
  candidates: AssignmentCandidate[],
  tenantId: string,
  fulfillment: Fulfillment,
  maxSimultaneous: number,
  /** Quem recusou/deixou vencer ESTE pedido nao recebe de novo (0021). */
  excludeMemberIds: string[] = [],
): AssignmentCandidate | null {
  const role = deliveryRoleFor(fulfillment);
  if (!role) return null;
  const excluded = new Set(excludeMemberIds);
  const eligible = candidates.filter(
    (c) => !excluded.has(c.id) && isEligibleForAutoAssign(c, tenantId, role, maxSimultaneous),
  );
  if (eligible.length === 0) return null;
  const lastAssigned = (c: AssignmentCandidate) =>
    c.last_assigned_at ? Date.parse(c.last_assigned_at) : Number.NEGATIVE_INFINITY;
  return [...eligible].sort(
    (a, b) =>
      a.activeDeliveries - b.activeDeliveries ||
      lastAssigned(a) - lastAssigned(b) ||
      Date.parse(a.created_at) - Date.parse(b.created_at) ||
      a.id.localeCompare(b.id),
  )[0];
}

/**
 * A pessoa pode PEGAR manualmente mais um pedido pronto sem dono?
 * (segundo simultaneo de quem ja esta levando um, ou primeiro de quem
 * estava ocupado/offline e voltou). Exige funcao certa, ativo e abaixo
 * do limite; disponibilidade nao barra o aceite manual consciente.
 */
export function canTakeAnother(
  candidate: Pick<AssignmentCandidate, "role" | "status" | "activeDeliveries">,
  fulfillment: Fulfillment,
  maxSimultaneous: number,
): boolean {
  const role = deliveryRoleFor(fulfillment);
  return (
    role !== null &&
    candidate.role === role &&
    candidate.status === "active" &&
    candidate.activeDeliveries < maxSimultaneous
  );
}

/** Atribuicao aguardando aceite venceu o tempo limite? (puro) */
export function assignmentExpired(
  order: { assignment_state?: string | null; assignment_deadline_at?: string | null; delivery_started_at?: string | null },
  now: Date = new Date(),
): boolean {
  if (order.assignment_state !== "awaiting_accept" || order.delivery_started_at) return false;
  if (!order.assignment_deadline_at) return false;
  return Date.parse(order.assignment_deadline_at) <= now.getTime();
}
