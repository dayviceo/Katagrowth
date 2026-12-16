/**
 * team - tipos de EQUIPE E OPERACAO (ideia do Dayvidson 2026-12-16).
 * Dono cadastra funcionarios com funcao; cada funcao tem sua tela:
 * garcom leva pedidos de mesa, cozinha prepara, entregador entrega.
 * Migration 0020: colunas em tenant_members/orders + operation_settings.
 */
import type { MemberRole } from "@/lib/auth/roles";
import type { ScheduleEntry } from "@/modules/team/schedule";
import type { Fulfillment } from "@/modules/orders/types";

export type MemberStatus = "pending" | "active" | "inactive";
export type MemberAvailability = "available" | "busy" | "offline";

export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  pending: "Convite pendente",
  active: "Ativo",
  inactive: "Desativado",
};

export const AVAILABILITY_LABELS: Record<MemberAvailability, string> = {
  available: "Disponivel",
  busy: "Ocupado",
  offline: "Offline",
};

/** Linha de tenant_members com as colunas da 0020 (tolerante a deploy antes dela). */
export interface TeamMember {
  id: string;
  tenant_id: string;
  user_id: string | null;
  role: MemberRole;
  display_name: string | null;
  invited_email: string | null;
  status: MemberStatus;
  availability: MemberAvailability;
  last_assigned_at: string | null;
  /** Telefone/WhatsApp do funcionario (0021), para o link do convite. */
  phone: string | null;
  /** Escala simples (0021); vazia sem migration/sem escala. */
  schedule: ScheduleEntry[];
  created_at: string;
  updated_at?: string;
}

/** Configuracao de operacao do restaurante (operation_settings, 0020). */
export interface OperationSettings {
  /** Atribuir garcom/entregador automaticamente ao ficar pronto. */
  autoAssign: boolean;
  /** manual: aceitar -> preparando -> pronto. auto: aceitar ja prepara. */
  kitchenFlow: "manual" | "auto";
  /** Entregas simultaneas por pessoa (1 ou 2). */
  maxSimultaneous: 1 | 2;
  /** Segundos para aceitar a atribuicao antes de reatribuir (0021). */
  acceptTimeoutSeconds: number;
}

export const DEFAULT_OPERATION_SETTINGS: OperationSettings = {
  autoAssign: true,
  kitchenFlow: "manual",
  maxSimultaneous: 1,
  acceptTimeoutSeconds: 60,
};

/** Quem leva cada tipo de pedido quando fica pronto. Retirada: ninguem. */
export function deliveryRoleFor(fulfillment: Fulfillment): "waiter" | "courier" | null {
  if (fulfillment === "table") return "waiter";
  if (fulfillment === "delivery") return "courier";
  return null;
}
