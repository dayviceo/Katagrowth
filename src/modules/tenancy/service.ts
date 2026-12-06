/**
 * tenancy - servico de dominio (Fase 3: gestao de clientes do DAYVI MASTER).
 * Leituras usam o cliente de sessao do admin (RLS: admin_read). Escritas
 * usam o service_role APOS revalidar platform_admin na server action
 * (politica tenants_service_role, 0008).
 *
 * NOTA D3: o status inicial de um tenant criado aqui e 'trial' (default
 * da coluna em 0002). D3 diz que nao ha trial gratuito: esse default e um
 * legado do banco a reconciliar na Fase 8 (assinaturas/Asaas). Criar o
 * tenant nao cria assinatura nem libera acesso pago.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createTenantSchema, updateTenantStatusSchema } from "@/modules/tenancy/schemas";
import type { Tenant, TenantDomain, TenantMember } from "@/modules/tenancy/types";

export async function listTenants(client: SupabaseClient): Promise<Tenant[]> {
  const { data, error } = await client
    .from("tenants")
    .select("id, name, slug, status, current_plan_id, created_at, updated_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Falha ao listar tenants: ${error.message}`);
  return (data ?? []) as Tenant[];
}

export async function getTenant(client: SupabaseClient, id: string): Promise<Tenant | null> {
  const { data, error } = await client
    .from("tenants")
    .select("id, name, slug, status, current_plan_id, created_at, updated_at")
    .eq("id", id)
    .is("deleted_at", null)
    .single();
  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Falha ao buscar tenant: ${error.message}`);
  }
  return data as Tenant;
}

export async function listTenantDomains(client: SupabaseClient, tenantId: string): Promise<TenantDomain[]> {
  const { data, error } = await client
    .from("tenant_domains")
    .select("id, tenant_id, domain, type, verified_at, created_at")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar dominios: ${error.message}`);
  return (data ?? []) as TenantDomain[];
}

export async function listTenantMembers(client: SupabaseClient, tenantId: string): Promise<TenantMember[]> {
  const { data, error } = await client
    .from("tenant_members")
    .select("id, tenant_id, user_id, role, created_at")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar membros: ${error.message}`);
  return (data ?? []) as TenantMember[];
}

export async function createTenant(client: SupabaseClient, input: unknown): Promise<Tenant> {
  const parsed = createTenantSchema.parse(input);
  const { data, error } = await client
    .from("tenants")
    .insert({ name: parsed.name, slug: parsed.slug })
    .select("id, name, slug, status, current_plan_id, created_at, updated_at")
    .single();
  if (error) throw new Error(`Falha ao criar tenant: ${error.message}`);
  return data as Tenant;
}

export async function updateTenantStatus(client: SupabaseClient, input: unknown): Promise<Tenant> {
  const parsed = updateTenantStatusSchema.parse(input);
  const { data, error } = await client
    .from("tenants")
    .update({ status: parsed.status })
    .eq("id", parsed.id)
    .select("id, name, slug, status, current_plan_id, created_at, updated_at")
    .single();
  if (error) throw new Error(`Falha ao atualizar status: ${error.message}`);
  return data as Tenant;
}
