/**
 * support - servico de dominio (Fase 3: CRM de leads do DAYVI MASTER).
 * Leituras usam o cliente de sessao do admin (RLS: admin_read). Escritas
 * usam o service_role APOS revalidar platform_admin na server action
 * (politica leads_service_role, migration 0012).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createLeadSchema, createTicketSchema, updateLeadSchema } from "@/modules/support/schemas";
import type { Lead, SupportTicket } from "@/modules/support/types";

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

/* ---------------- chamados de suporte do restaurante (Fase 4) ---------------- */

export async function listOwnTickets(client: SupabaseClient, tenantId: string): Promise<SupportTicket[]> {
  const { data, error } = await client
    .from("support_tickets")
    .select("id, tenant_id, created_by, subject, message, status, created_at")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Falha ao listar chamados: ${error.message}`);
  return (data ?? []) as SupportTicket[];
}

export async function createTicket(client: SupabaseClient, input: unknown, createdBy: string | null): Promise<SupportTicket> {
  const parsed = createTicketSchema.parse(input);
  const { data, error } = await client
    .from("support_tickets")
    .insert({
      tenant_id: parsed.tenant_id,
      created_by: createdBy,
      subject: parsed.subject,
      message: parsed.message,
    })
    .select("id, tenant_id, created_by, subject, message, status, created_at")
    .single();
  if (error) throw new Error(`Falha ao criar chamado: ${error.message}`);
  return data as SupportTicket;
}
