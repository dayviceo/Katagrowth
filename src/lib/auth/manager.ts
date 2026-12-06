import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { User } from "@supabase/supabase-js";
import type { MemberRole } from "@/lib/auth/roles";
import type { Tenant, TenantMember } from "@/modules/tenancy/types";

export interface ManagerSession {
  user: User;
  /** Nome do usuario (profiles.name), quando existir. */
  name: string;
  tenant: Tenant;
  tenantId: string;
  member: TenantMember;
  role: MemberRole;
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

  const { data: members } = await supabase
    .from("tenant_members")
    .select("id, tenant_id, user_id, role, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  if (!members || members.length === 0) return null;
  const member = members[0] as TenantMember;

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

  return {
    user,
    name: (profile as { name?: string } | null)?.name ?? user.email ?? "Restaurante",
    tenant: tenant as Tenant,
    tenantId: member.tenant_id,
    member,
    role: member.role as MemberRole,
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
  return manager;
}
