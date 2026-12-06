/**
 * support - servico de dominio (Fase 3: CRM de leads do DAYVI MASTER).
 * Leituras usam o cliente de sessao do admin (RLS: admin_read). Escritas
 * usam o service_role APOS revalidar platform_admin na server action
 * (politica leads_service_role, migration 0012).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createLeadSchema, updateLeadSchema } from "@/modules/support/schemas";
import type { Lead } from "@/modules/support/types";

export async function listLeads(client: SupabaseClient): Promise<Lead[]> {
  const { data, error } = await client
    .from("leads")
    .select("id, tenant_id, name, contact, source, stage, next_action, created_at, updated_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Falha ao listar leads: ${error.message}`);
  return (data ?? []) as Lead[];
}

export async function createLead(client: SupabaseClient, input: unknown): Promise<Lead> {
  const parsed = createLeadSchema.parse(input);
  const { data, error } = await client
    .from("leads")
    .insert({
      name: parsed.name,
      contact: parsed.contact,
      source: parsed.source ?? null,
      stage: parsed.stage,
      next_action: parsed.next_action ?? null,
    })
    .select("id, tenant_id, name, contact, source, stage, next_action, created_at, updated_at")
    .single();
  if (error) throw new Error(`Falha ao criar lead: ${error.message}`);
  return data as Lead;
}

export async function updateLead(client: SupabaseClient, input: unknown): Promise<Lead> {
  const parsed = updateLeadSchema.parse(input);
  const { data, error } = await client
    .from("leads")
    .update({ stage: parsed.stage, next_action: parsed.next_action ?? null })
    .eq("id", parsed.id)
    .select("id, tenant_id, name, contact, source, stage, next_action, created_at, updated_at")
    .single();
  if (error) throw new Error(`Falha ao atualizar lead: ${error.message}`);
  return data as Lead;
}
