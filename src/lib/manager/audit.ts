/**
 * FOOD MANAGER - auditoria com o cliente de sessao (Fase 4).
 * Diferente do Master (service_role), o Manager grava audit_logs com o
 * proprio cliente RLS do membro: a policy audit_logs_tenant_access
 * (0008) permite insert quando tenant_id esta em user_tenant_ids().
 * Assim a auditoria funciona com apenas a anon key configurada.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export async function recordManagerAudit(
  client: SupabaseClient,
  input: {
    actorId: string;
    tenantId: string;
    action: string;
    entity: string;
    entityId?: string | null;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  },
): Promise<void> {
  const { error } = await client.from("audit_logs").insert({
    actor_id: input.actorId,
    tenant_id: input.tenantId,
    action: input.action,
    entity: input.entity,
    entity_id: input.entityId ?? null,
    before_data: input.before ?? null,
    after_data: input.after ?? null,
  });
  if (error) throw new Error(`Falha ao gravar auditoria: ${error.message}`);
}
