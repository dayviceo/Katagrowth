/**
 * notifications - central de avisos dentro do app (2026-12-16).
 * Avisos gravados (migration 0021): convite aceito (para dono/gerente),
 * pedido atribuido (para garcom/entregador), escala de hoje. Sino com
 * contador no Manager; lista em /manager/notifications.
 * Escrita via service_role no servidor apos validar quem pede; leitura
 * com cliente de sessao (RLS: so os proprios avisos). Sem a 0021,
 * tudo degrada para lista vazia — nada quebra.
 *
 * Push: todo aviso NOVO (sem dedupe) tambem dispara Web Push
 * best-effort para os aparelhos do membro (push.ts/webpush.ts) —
 * convite aceito, atribuicao aguardando aceite, escala, atencao da
 * cozinha. Sem chaves VAPID, o push retorna sent=false e nada muda.
 * `push: false` desliga para avisos gerados com o app aberto (ex.:
 * escala do dia na abertura da tela, que nao deve apitar no bolso).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isPushConfigured,
  sendWebPushToMember,
  sendWebPushToMembers,
} from "@/modules/notifications/push";

/**
 * Exibição: avisos gravados antes da revisão de pt-BR vieram sem
 * acentos ("levar a mesa", "Aceite em ate 60 segundos"). A lista
 * corrige as frases conhecidas na hora de mostrar, sem reescrever o
 * registro; textos novos já nascem acentuados.
 */
const DISPLAY_FIXES: [RegExp, string][] = [
  [/levar a mesa/g, "levar à mesa"],
  [/\bAtribuicao\b/g, "Atribuição"],
  [/\batribuicao\b/g, "atribuição"],
  [/\batribuido\b/g, "atribuído"],
  [/\bAtencao\b/g, "Atenção"],
  [/\batencao\b/g, "atenção"],
  [/\bFuncionario\b/g, "Funcionário"],
  [/\bfuncionario\b/g, "funcionário"],
  [/\bhorarios\b/g, "horários"],
  [/\besta aguardando\b/g, "está aguardando"],
  [/\bvoce\b/g, "você"],
  [/\bate\b/g, "até"],
  [/\bnao\b/g, "não"],
];

export function displayNotificationText(text: string): string {
  return DISPLAY_FIXES.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);
}

/**
 * Aviso de atribuição cujo prazo de aceite já passou: não é mais
 * ação atual e a lista o rebaixa visualmente (selo "Expirado", sem
 * vermelho urgente). O prazo vem do corpo ("Aceite em até N
 * segundos"); sem ele, vale o padrão de 60s da operação.
 */
export function isExpiredAssignment(
  notification: Pick<AppNotification, "type" | "body" | "created_at">,
  now: number = Date.now(),
): boolean {
  if (notification.type !== "order_assigned") return false;
  const match = /(\d+)\s*segundos/.exec(notification.body ?? "");
  const deadlineSeconds = match ? Number(match[1]) : 60;
  const created = Date.parse(notification.created_at);
  if (Number.isNaN(created)) return false;
  return now - created > deadlineSeconds * 1000;
}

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

/**
 * Grava o aviso e, se ele for novo, dispara o push do membro.
 * Retorna true somente quando a linha foi criada (dedupe = false,
 * sem push repetido). Nunca lanca: aviso nao derruba o fluxo.
 */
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
    /** Padrao true; false para aviso gerado com o app ja aberto. */
    push?: boolean;
  },
): Promise<boolean> {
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
  if (error) {
    if (error.code !== "23505" && !isMissingNotifications(error)) {
      console.error("notifications insert:", error.message);
    }
    return false;
  }
  // Sem chaves VAPID nem consulta assinaturas: custo zero no fluxo.
  if (input.push !== false && input.memberId && isPushConfigured()) {
    await sendWebPushToMember(service, input.memberId, {
      title: input.title,
      body: input.body ?? "",
      link: input.link ?? "/manager/notifications",
    }).catch(() => null);
  }
  return true;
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
  const rows = (data ?? []) as { id: string; user_id: string | null }[];
  // Avisos gravados sem push individual; um unico envio em lote para
  // quem recebeu aviso novo (uma consulta de assinaturas, paralelo).
  const created = await Promise.all(
    rows.map(async (row) => ({
      row,
      isNew: await createNotification(service, {
        tenantId,
        memberId: row.id,
        userId: row.user_id,
        ...input,
        push: false,
      }),
    })),
  );
  const memberIds = created.filter((c) => c.isNew).map((c) => c.row.id);
  if (memberIds.length > 0 && isPushConfigured()) {
    await sendWebPushToMembers(service, memberIds, {
      title: input.title,
      body: input.body ?? "",
      link: input.link ?? "/manager/notifications",
    }).catch(() => null);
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
  const rows = ((data ?? []) as { id: string; user_id: string | null }[]).filter(
    (row) => !input.excludeMemberId || row.id !== input.excludeMemberId,
  );
  const created = await Promise.all(
    rows.map(async (row) => ({
      row,
      isNew: await createNotification(service, {
        tenantId,
        memberId: row.id,
        userId: row.user_id,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        dedupeKey: input.dedupeKey ? `${input.dedupeKey}:${row.id}` : null,
        push: false,
      }),
    })),
  );
  // Push so para aviso novo: o dedupe de 5 min do "chamar atencao"
  // tambem segura o apito repetido, nao so a linha no sino.
  const memberIds = created.filter((c) => c.isNew).map((c) => c.row.id);
  if (memberIds.length > 0 && isPushConfigured()) {
    await sendWebPushToMembers(service, memberIds, {
      title: input.title,
      body: input.body ?? "",
      link: input.link ?? "/manager/notifications",
    }).catch(() => null);
  }
  return rows.length;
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
