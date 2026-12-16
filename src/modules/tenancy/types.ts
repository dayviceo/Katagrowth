/** tenancy - tipos. Tenant / dominio / membro. */
export interface TenantRef { tenant_id: string }

export type TenantStatus = "trial" | "active" | "suspended" | "cancelled";

export const TENANT_STATUS_LABELS: Record<TenantStatus, string> = {
  trial: "Trial (legado do banco)",
  active: "Ativo",
  suspended: "Suspenso",
  cancelled: "Cancelado",
};

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  current_plan_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantDomain {
  id: string;
  tenant_id: string;
  domain: string;
  type: string;
  verified_at: string | null;
  created_at: string;
}

export interface TenantMember {
  id: string;
  tenant_id: string;
  /** Null enquanto o convite esta pendente (0020). */
  user_id: string | null;
  role: string;
  display_name?: string | null;
  invited_email?: string | null;
  status?: "pending" | "active" | "inactive";
  availability?: "available" | "busy" | "offline";
  last_assigned_at?: string | null;
  phone?: string | null;
  schedule?: unknown;
  created_at: string;
}
