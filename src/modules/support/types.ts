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
