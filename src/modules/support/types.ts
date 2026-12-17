/** support - tipos. Leads (CRM) e chamados de suporte. */
import type { LeadStage } from "@/modules/support/schemas";

export interface TenantRef { tenant_id: string }

export interface Lead {
  id: string;
  tenant_id: string | null;
  name: string;
  contact: string;
  source: string | null;
  stage: LeadStage | string;
  next_action: string | null;
  created_at: string;
  updated_at: string;
}

export const TICKET_STATUS_LABELS: Record<string, string> = {
  open: "Aberto",
  in_progress: "Em atendimento",
  waiting_customer: "Aguardando você",
  closed: "Encerrado",
};
export function ticketStatusLabel(status: string): string {
  return TICKET_STATUS_LABELS[status] ?? "Em acompanhamento";
}

export interface SupportTicket {
  id: string;
  tenant_id: string;
  created_by: string | null;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}
