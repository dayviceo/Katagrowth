/**
 * notifications - central de avisos dentro do app (2026-12-16).
 * Avisos gravados (migration 0021): convite aceito (para dono/gerente),
 * pedido atribuido (para garcom/entregador), escala de hoje. Sino com
 * contador no Manager; lista em /manager/notifications.
 * Escrita via service_role no servidor apos validar quem pede; leitura
 * com cliente de sessao (RLS: so os proprios avisos). Sem a 0021,
 * tudo degrada para lista vazia — nada quebra.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AppNotification {
  id: string;
  tenant_id: string | null;
  member_id: string | null;
  user_id: string | null;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

function isMissingNotifications(error: { message?: string } | null): boolean {
  return !!error && /notifications|push_subscriptions|customer_profiles/.test(error.message ?? "");
}

export async function createNotification(
  service: SupabaseClient,
  input: {
    tenantId: string;
    memberId?: string | null;
    userId?: string | null;
    type: string;
    title: string;
    body?: string | null;
    link?: string | null;
    dedupeKey?: string | null;
  },
): Promise<void> {
  const { error } = await service.from("notifications").insert({
    tenant_id: input.tenantId,
    member_id: input.memberId ?? null,
    user_id: input.userId ?? null,
    type: input.type,
    title: input.title,
    body: input.body ?? null,
    link: input.link ?? null,
    dedupe_key: input.dedupeKey ?? null,
  });
  // Aviso nunca derruba o fluxo principal (pedido/convite ja gravados);
  // dedupe (23505) e tabela ausente (sem 0021) sao esperados.
  if (error && error.code !== "23505" && !isMissingNotifications(error)) {
    console.error("notifications insert:", error.message);
  }
}

/** Avisa dono(s)/gerente(s) ativos do tenant (ex.: convite aceito). */
export async function notifyManagers(
  service: SupabaseClient,
  tenantId: string,
  input: { type: string; title: string; body?: string | null; link?: string | null },
): Promise<void> {
  const { data } = await service
    .from("tenant_members")
    .select("id, user_id")
    .eq("tenant_id", tenantId)
    .in("role", ["owner", "manager"])
    .eq("status", "active");
  for (const row of (data ?? []) as { id: string; user_id: string | null }[]) {
    await createNotification(service, {
      tenantId,
      memberId: row.id,
      userId: row.user_id,
      ...input,
    });
  }
}

/** Avisa membros ativos das funcoes dadas (ex.: garcom chama a cozinha). */
export async function notifyRoles(
  service: SupabaseClient,
  tenantId: string,
  roles: string[],
  input: {
    type: string;
    title: string;
    body?: string | null;
    link?: string | null;
    dedupeKey?: string | null;
    excludeMemberId?: string | null;
  },
): Promise<number> {
  const { data } = await service
    .from("tenant_members")
    .select("id, user_id")
    .eq("tenant_id", tenantId)
    .in("role", roles)
    .eq("status", "active");
  let sent = 0;
  for (const row of (data ?? []) as { id: string; user_id: string | null }[]) {
    if (input.excludeMemberId && row.id === input.excludeMemberId) continue;
    await createNotification(service, {
      tenantId,
      memberId: row.id,
      userId: row.user_id,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      link: input.link ?? null,
      dedupeKey: input.dedupeKey ? `${input.dedupeKey}:${row.id}` : null,
    });
    sent++;
  }
  return sent;
}

export async function listMyNotifications(
  client: SupabaseClient,
  limit = 50,
): Promise<AppNotification[]> {
  const { data, error } = await client
    .from("notifications")
    .select("id, tenant_id, member_id, user_id, type, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data ?? []) as AppNotification[];
}

export async function countUnreadNotifications(client: SupabaseClient): Promise<number> {
  const { count, error } = await client
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  if (error) return 0;
  return count ?? 0;
}

export async function markAllNotificationsRead(client: SupabaseClient): Promise<void> {
  await client
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
}
