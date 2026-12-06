/**
 * Registros de auditoria e eventos internos do DAYVI MASTER (Fase 3).
 * Server-only: usam o service_role APOS a server action revalidar o
 * perfil platform_admin. As politicas service_role existem em 0008
 * (audit_logs, domain_events). Nenhum envio ao Make aqui (Fase 10).
 */
import { createServiceRoleClient } from "@/lib/supabase/server";
import type { DomainEventType } from "@/lib/events/domain-events";

export async function recordAudit(input: {
  actorId: string;
  tenantId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}): Promise<void> {
  const client = createServiceRoleClient();
  const { error } = await client.from("audit_logs").insert({
    actor_id: input.actorId,
    tenant_id: input.tenantId ?? null,
    action: input.action,
    entity: input.entity,
    entity_id: input.entityId ?? null,
    before_data: input.before ?? null,
    after_data: input.after ?? null,
  });
  if (error) throw new Error(`Falha ao gravar auditoria: ${error.message}`);
}

export async function recordDomainEvent(input: {
  type: DomainEventType;
  tenantId?: string | null;
  payload: Record<string, unknown>;
}): Promise<void> {
  const client = createServiceRoleClient();
  const { error } = await client.from("domain_events").insert({
    type: input.type,
    tenant_id: input.tenantId ?? null,
    payload: input.payload,
    delivery_status: "pending",
  });
  if (error) throw new Error(`Falha ao gravar evento interno: ${error.message}`);
}
