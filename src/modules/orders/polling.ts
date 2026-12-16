/**
 * orders/polling - logica PURA do polling leve (Sprint Estabilidade P0-1,
 * Erro 1102 da Cloudflare). Sem banco, sem Next, sem DOM: usada no
 * servidor (assinatura de versao), no cliente (decidir refresh/backoff)
 * e testavel isolada (tests/isolation/estabilidade-polling.test.ts).
 *
 * Ideia central: em vez de router.refresh() (SSR inteiro) a cada ciclo,
 * o cliente busca uma ASSINATURA enxuta dos pedidos abertos e so
 * recarrega a pagina quando ela muda. A assinatura usa updated_at
 * (trigger orders_updated_at, migration 0006: toda escrita bumpa),
 * status e atribuicao — qualquer transicao relevante muda a assinatura.
 * Pedido que conclui/cancela SAI do conjunto aberto, entao tambem muda.
 * Mudanca so em pedido ja fechado (ex.: avaliacao) nao dispara refresh
 * das telas de operacao — aceitavel: aparece no proximo refresh real.
 */

export const OPEN_ORDER_STATUSES = ["received", "accepted", "preparing", "ready"] as const;
export const CLOSED_ORDER_STATUSES = ["completed", "cancelled"] as const;

/** Teto do conjunto aberto vigiado/listado (operacao real cabe folgado). */
export const OPEN_ORDERS_LIMIT = 50;
/** Fechados recentes na lista sem filtro (historico curto, nao arquivo). */
export const RECENT_CLOSED_ORDERS_LIMIT = 20;
/** Lista filtrada por um status (ex.: Concluidos) na tela Pedidos. */
export const FILTERED_ORDERS_LIMIT = 40;

/** Linha enxuta de versao: so o que a assinatura precisa. */
export interface OrderVersionRow {
  id: string;
  status: string;
  updated_at: string;
  assigned_member_id?: string | null;
  assignment_state?: string | null;
  assignment_deadline_at?: string | null;
  delivery_started_at?: string | null;
}

/**
 * Atribuicao aguardando aceite com prazo vencido. Espelha
 * assignmentExpired (modules/team/assignment) sem importar o modulo de
 * equipe para o cliente; os dois precisam concordar — teste cobre.
 */
export function isAssignmentExpiredRow(row: OrderVersionRow, nowMs: number): boolean {
  if (row.assignment_state !== "awaiting_accept" || row.delivery_started_at) return false;
  if (!row.assignment_deadline_at) return false;
  const deadline = Date.parse(row.assignment_deadline_at);
  return Number.isFinite(deadline) && deadline <= nowMs;
}

export function hasExpiredAssignment(rows: OrderVersionRow[], nowMs: number): boolean {
  return rows.some((row) => isAssignmentExpiredRow(row, nowMs));
}

/**
 * Assinatura deterministica do conjunto de pedidos abertos.
 * Independe da ordem das linhas. O flag de atribuicao vencida entra por
 * linha: o simples passar do prazo (sem nenhuma escrita) muda a
 * assinatura e dispara o refresh/expiracao no proximo poll.
 */
export function ordersSignature(rows: OrderVersionRow[], nowMs: number): string {
  const parts = rows
    .map(
      (row) =>
        `${row.id}|${row.status}|${row.updated_at}|${row.assigned_member_id ?? ""}|${
          row.assignment_state ?? ""
        }|${isAssignmentExpiredRow(row, nowMs) ? "expired" : ""}`,
    )
    .sort();
  return `${rows.length}:${parts.join(";")}`;
}

/**
 * Assinatura a partir da lista que a pagina ja renderizou (filtra os
 * abertos). Precisa bater com a do endpoint orders-version: mesmo
 * conjunto (abertos, limite OPEN_ORDERS_LIMIT, mais recentes primeiro
 * na consulta — listOrders garante) e mesma funcao.
 */
export function openOrdersSignature(rows: OrderVersionRow[], nowMs: number): string {
  const open = new Set<string>(OPEN_ORDER_STATUSES);
  return ordersSignature(
    rows.filter((row) => open.has(row.status)).slice(0, OPEN_ORDERS_LIMIT),
    nowMs,
  );
}

/* ---------------- decisao de refresh por versao ---------------- */

export interface VersionPollState {
  /** Assinatura que a pagina renderizada no servidor ja reflete. */
  confirmed: string | null;
  /** Assinatura nova aguardando o refresh pousar na tela. */
  pending: string | null;
  pendingSinceMs: number;
}

export const initialVersionPollState = (confirmed: string | null): VersionPollState => ({
  confirmed,
  pending: null,
  pendingSinceMs: 0,
});

/** Se o refresh nao pousou nesse tempo, tenta de novo (1102/rede). */
export const VERSION_REFRESH_RETRY_MS = 16_000;

/**
 * Decide, a cada poll de versao, se vale router.refresh().
 * - Sem base confirmada (primeiro poll): adota como base, sem refresh
 *   (a pagina acabou de renderizar no servidor).
 * - Assinatura igual a confirmada: nada mudou, sem refresh.
 * - Assinatura nova: refresh uma vez e aguarda pousar (a pagina nova
 *   confirma via prop); se nao pousar em VERSION_REFRESH_RETRY_MS,
 *   refresh de novo — nunca fica preso numa tela velha em silencio.
 */
export function decideVersionPoll(
  state: VersionPollState,
  nextSignature: string,
  nowMs: number,
  options?: { confirmOnRefresh?: boolean },
): { refresh: boolean; state: VersionPollState } {
  if (state.confirmed === null) {
    return { refresh: false, state: { confirmed: nextSignature, pending: null, pendingSinceMs: 0 } };
  }
  if (nextSignature === state.confirmed) {
    return { refresh: false, state: { ...state, pending: null, pendingSinceMs: 0 } };
  }
  if (state.pending === nextSignature && nowMs - state.pendingSinceMs < VERSION_REFRESH_RETRY_MS) {
    return { refresh: false, state };
  }
  if (options?.confirmOnRefresh) {
    // Pagina sem assinatura do servidor (ex.: Pedidos filtrado): nao ha
    // prop para confirmar que o refresh pousou, entao confirma otimista
    // para nao recarregar a cada retry; a proxima mudanca dispara de novo.
    return {
      refresh: true,
      state: { confirmed: nextSignature, pending: null, pendingSinceMs: 0 },
    };
  }
  return {
    refresh: true,
    state: { confirmed: state.confirmed, pending: nextSignature, pendingSinceMs: nowMs },
  };
}

/** A pagina re-renderizou: a assinatura dela vira a confirmada. */
export function confirmVersion(state: VersionPollState, signature: string): VersionPollState {
  return { confirmed: signature, pending: null, pendingSinceMs: 0 };
}

/* ---------------- ritmo adaptativo ---------------- */

export const MAX_POLL_BACKOFF_MS = 30_000;

/**
 * Atraso ate o proximo poll: base no sucesso; dobra a cada erro
 * consecutivo (8s -> 16s -> 30s teto) para nao martelar um Worker ja
 * no limite (1102) nem gastar bateria/dados com a rede fora.
 */
export function nextPollDelayMs(baseMs: number, consecutiveErrors: number): number {
  if (consecutiveErrors <= 0) return baseMs;
  return Math.min(baseMs * 2 ** consecutiveErrors, MAX_POLL_BACKOFF_MS);
}

/** Aba oculta nao polla; ao voltar, poll imediato (hook do cliente). */
export function shouldPoll(visibilityState: string): boolean {
  return visibilityState === "visible";
}
