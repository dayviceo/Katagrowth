import { redirect } from "next/navigation";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { User } from "@supabase/supabase-js";
import { isMemberRole, type MemberRole } from "@/lib/auth/roles";
import type { Tenant, TenantMember, TenantStatus } from "@/modules/tenancy/types";
import { activatePendingInvites } from "@/modules/team/service";
import type { TeamMember } from "@/modules/team/types";
import { parseSchedule } from "@/modules/team/schedule";

/**
 * Status do tenant que BLOQUEIAM o acesso ao Manager (auditoria gap 2):
 * 'suspended' e 'cancelled' (enum tenant_status da 0001). Quem esta
 * nessas situacoes ve apenas a pagina /manager/suspended — nao edita
 * catalogo nem configuracoes, mesmo com o vinculo ativo em
 * tenant_members.
 *
 * 'trial' e 'active' entram normalmente. Decisao: 'trial' e o padrao
 * atual de criacao de tenant (0002) e bloquear esse estado trancaria
 * o primeiro uso legitimo de um restaurante recem-criado. Inadimplencia
 * e periodo de graca sao da assinatura (Fase 8), nao do tenant — nada
 * de logica de cobranca aqui.
 */
export const BLOCKED_TENANT_STATUSES: TenantStatus[] = ["suspended", "cancelled"];

/** O tenant esta impedido de usar o Manager neste momento? (puro, testavel) */
export function isTenantBlocked(status: TenantStatus): boolean {
  return BLOCKED_TENANT_STATUSES.includes(status);
}

export interface ManagerSession {
  user: User;
  /** Nome do usuario (profiles.name), quando existir. */
  name: string;
  tenant: Tenant;
  tenantId: string;
  member: TenantMember;
  role: MemberRole;
  /** Membro completo (equipe/operacao); campos novos tem padrao seguro. */
  teamMember: TeamMember;
}

/**
 * FOOD MANAGER - guarda de acesso (Fase 4).
 * O usuario precisa ter uma linha em tenant_members: o tenant_id vem
 * dessa linha (a mais antiga, se houver mais de uma), NUNCA de dado
 * enviado pelo cliente. O operador da plataforma sem vinculo de membro
 * NAO entra no Manager (o ambiente dele e o Master).
 * Retorna null quando nao ha sessao, quando o Supabase nao esta
 * configurado, quando nao ha membro vinculado ou quando o tenant nao
 * existe mais. O perfil e o membro sao lidos do banco a cada chamada.
 */
export async function getCurrentManager(): Promise<ManagerSession | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const MEMBER_COLUMNS =
    "id, tenant_id, user_id, role, display_name, invited_email, status, availability, last_assigned_at, phone, schedule, created_at";
  const loadMembers = async () => {
    let { data, error }: { data: unknown; error: { message: string } | null } = await supabase
      .from("tenant_members")
      .select(MEMBER_COLUMNS)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });
    if (error && /phone|schedule/.test(error.message)) {
      ({ data, error } = await supabase
        .from("tenant_members")
        .select("id, tenant_id, user_id, role, display_name, invited_email, status, availability, last_assigned_at, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }));
    }
    if (error && /display_name|invited_email|availability|last_assigned_at/.test(error.message)) {
      // Deploy antes da 0020: colunas de equipe ainda nao existem.
      ({ data, error } = await supabase
        .from("tenant_members")
        .select("id, tenant_id, user_id, role, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true }));
    }
    return (data ?? []) as unknown as TenantMember[];
  };
  let members = await loadMembers();
  if (members.length === 0 && user.email) {
    // Primeiro acesso do funcionario: convite pendente com este e-mail
    // ativa sozinho (service_role no servidor, apos o login provar o
    // e-mail). Sem chave de servico, segue sem vinculo (erro honesto).
    try {
      const activated = await activatePendingInvites(createServiceRoleClient(), user);
      if (activated > 0) members = await loadMembers();
    } catch {
      /* convite nao ativado: login mostra erro=notenant */
    }
  }
  const activeMembers = members.filter((m) => (m.status ?? "active") === "active");
  if (activeMembers.length === 0) return null;
  const member = activeMembers[0];

  const { data: tenant } = await supabase
    .from("tenants")
    .select("id, name, slug, status, current_plan_id, created_at, updated_at")
    .eq("id", member.tenant_id)
    .is("deleted_at", null)
    .single();
  if (!tenant) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("name")
    .eq("user_id", user.id)
    .single();

  const role: MemberRole = isMemberRole(member.role) ? member.role : "staff";
  return {
    user,
    name:
      member.display_name ??
      (profile as { name?: string } | null)?.name ??
      user.email ??
      "Restaurante",
    tenant: tenant as Tenant,
    tenantId: member.tenant_id,
    member,
    role,
    teamMember: {
      id: member.id,
      tenant_id: member.tenant_id,
      user_id: member.user_id,
      role,
      display_name: member.display_name ?? null,
      invited_email: member.invited_email ?? null,
      status: member.status ?? "active",
      availability: member.availability ?? "offline",
      last_assigned_at: member.last_assigned_at ?? null,
      phone: (member as { phone?: string | null }).phone ?? null,
      schedule: parseSchedule((member as { schedule?: unknown }).schedule),
      created_at: member.created_at,
    },
  };
}

/** Usar no topo de layouts/paginas do Manager: redireciona quem nao tem vinculo. */
export async function requireManager(): Promise<ManagerSession> {
  if (!isSupabaseConfigured()) {
    redirect("/manager/login?error=config");
  }
  const manager = await getCurrentManager();
  if (!manager) {
    redirect("/manager/login?error=notenant");
  }
  // Tenant suspenso/cancelado: o vinculo existe, mas o acesso ao painel
  // fica bloqueado ate o operador reativar (ver BLOCKED_TENANT_STATUSES).
  if (isTenantBlocked(manager.tenant.status)) {
    redirect("/manager/suspended");
  }
  return manager;
}
