/**
 * orders/list-view — Sprint 3 Parte C: pedidos abertos primeiro.
 *
 * Lógica PURA (sem banco, sem Next, sem DOM) da tela Pedidos:
 * agrupar abertos/fechados, buscar, filtrar por tipo e separar o que
 * a LISTA pode mostrar do que só aparece no DETALHE (telefone).
 *
 * Decisão de custo (documentada): busca e filtro rodam sobre o
 * conjunto que a página JÁ carregou via listOrders (abertos até
 * OPEN_ORDERS_LIMIT + fechados recentes, ou FILTERED_ORDERS_LIMIT de
 * um status) — nenhuma consulta extra, nenhum custo novo por tecla.
 * Os parâmetros vivem na URL (searchParams, formulário GET): o
 * polling leve do Sprint 1 faz router.refresh() preservando a URL,
 * então busca/filtro sobrevivem à atualização automática, e o link
 * filtrado é compartilhável. Limite honesto: a busca enxerga só os
 * pedidos carregados nesta lista, não o histórico inteiro — a tela
 * diz isso em texto, sem prometer o que não busca.
 */
import { APP_TIME_ZONE, dateKeyInAppTimeZone } from "@/lib/format";
import { CLOSED_ORDER_STATUSES, OPEN_ORDER_STATUSES } from "@/modules/orders/polling";
import type { Fulfillment, OrderStatus, OrderWithItems } from "@/modules/orders/types";

export type OrderGroup = "abertos" | "fechados";

export const ORDER_GROUPS: { value: OrderGroup; label: string }[] = [
  { value: "abertos", label: "Abertos" },
  { value: "fechados", label: "Fechados" },
];

/** Status de cada aba, na ordem operacional (fila -> histórico). */
export const GROUP_STATUSES: Record<OrderGroup, readonly OrderStatus[]> = {
  abertos: OPEN_ORDER_STATUSES,
  fechados: CLOSED_ORDER_STATUSES,
};

export function isOpenStatus(status: OrderStatus): boolean {
  return (OPEN_ORDER_STATUSES as readonly string[]).includes(status);
}

export function groupForStatus(status: OrderStatus): OrderGroup {
  return isOpenStatus(status) ? "abertos" : "fechados";
}

/**
 * Agrupa preservando a ordem de entrada dentro de cada grupo (a
 * consulta já entrega mais recentes primeiro). A lista abre nos
 * abertos: fechado nunca aparece misturado na fila de operação.
 */
export function groupOrders<T extends { status: OrderStatus }>(
  orders: readonly T[],
): Record<OrderGroup, T[]> {
  const grouped: Record<OrderGroup, T[]> = { abertos: [], fechados: [] };
  for (const order of orders) grouped[groupForStatus(order.status)].push(order);
  return grouped;
}

/* ---------------- busca (código / nome / telefone) ---------------- */

/** Minúsculas sem acento: "joao" acha "João", "kg-ab12" acha "KG-AB12". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Campos mínimos para buscar — telefone entra na busca, não na lista. */
export interface SearchableOrder {
  short_code: string | null;
  customer_name: string | null;
  customer_contact: string | null;
}

/**
 * Casa por código (com ou sem "#"/prefixo), nome (sem acento) ou
 * telefone (só dígitos: "(47) 99999-1234" acha "999991234" e
 * vice-versa). Consulta vazia casa tudo. Telefone só é comparado
 * quando a consulta tem dígitos suficientes para não casar qualquer
 * nome com número solto no código.
 */
export function matchesOrderSearch(order: SearchableOrder, query: string): boolean {
  const q = normalizeSearchText(query).replace(/^#/, "");
  if (!q) return true;
  const code = normalizeSearchText(order.short_code ?? "");
  const qAlnum = q.replace(/[^a-z0-9]/g, "");
  if (code && (code.includes(q) || (qAlnum.length >= 2 && code.replace(/[^a-z0-9]/g, "").includes(qAlnum)))) {
    return true;
  }
  const name = normalizeSearchText(order.customer_name ?? "");
  if (name && name.includes(q)) return true;
  const queryDigits = digitsOnly(query);
  if (queryDigits.length >= 4) {
    const phoneDigits = digitsOnly(order.customer_contact ?? "");
    if (phoneDigits && phoneDigits.includes(queryDigits)) return true;
  }
  return false;
}

/* ---------------- filtro completo da lista ---------------- */

export interface OrderListFilter {
  group: OrderGroup;
  status: OrderStatus | null;
  fulfillment: Fulfillment | null;
  query: string;
  /**
   * Período opcional (YYYY-MM-DD, fuso do app) vindo de link de
   * métrica (dashboard/estatísticas): `de`/`fim` na URL. Ausente =
   * sem filtro de data (comportamento de sempre). Quando presente, a
   * página também limita a consulta no banco (listOrders com range),
   * para o período antigo não depender dos fechados recentes.
   */
  dateFrom?: string;
  dateTo?: string;
  /** Bloco de 3 horas do dia (0–7) no fuso do app; `bloco` na URL. */
  hourBlock?: number;
}

export function hasOrderDateFilter(filter: OrderListFilter): boolean {
  return Boolean(filter.dateFrom && filter.dateTo);
}

function hourInAppTimeZone(instant: Date): number {
  const part = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE, hour: "2-digit", hourCycle: "h23",
  }).formatToParts(instant).find((p) => p.type === "hour");
  return Number(part?.value ?? "0") % 24;
}

/** Pedido dentro do período/bloco do filtro (sem período = sempre). */
export function matchesOrderDateFilter(
  order: { created_at: string },
  filter: Pick<OrderListFilter, "dateFrom" | "dateTo" | "hourBlock">,
): boolean {
  if (!filter.dateFrom || !filter.dateTo) return true;
  const created = new Date(order.created_at);
  const key = dateKeyInAppTimeZone(created);
  if (key < filter.dateFrom || key > filter.dateTo) return false;
  if (filter.hourBlock !== undefined) {
    return Math.floor(hourInAppTimeZone(created) / 3) === filter.hourBlock;
  }
  return true;
}

/**
 * Filtra o conjunto já carregado: aba (abertos/fechados), status
 * dentro da aba, tipo (mesa/delivery/retirada), período/bloco
 * opcional e busca. Status de outra aba nunca vaza: quem manda é
 * o grupo.
 */
export function filterOrders<T extends SearchableOrder & { status: OrderStatus; fulfillment: Fulfillment; created_at: string }>(
  orders: readonly T[],
  filter: OrderListFilter,
): T[] {
  return orders.filter(
    (order) =>
      groupForStatus(order.status) === filter.group &&
      (filter.status === null || order.status === filter.status) &&
      (filter.fulfillment === null || order.fulfillment === filter.fulfillment) &&
      matchesOrderDateFilter(order, filter) &&
      matchesOrderSearch(order, filter.query),
  );
}

const ALL_STATUSES: readonly OrderStatus[] = [...OPEN_ORDER_STATUSES, ...CLOSED_ORDER_STATUSES];
const ALL_FULFILLMENTS: readonly Fulfillment[] = ["table", "delivery", "pickup"];

/**
 * Lê searchParams com validação: valor inválido cai no padrão
 * (abertos, sem filtro) em vez de quebrar ou mostrar lista vazia
 * sem explicação. `status` válido manda na aba (link antigo
 * ?status=completed continua abrindo nos fechados).
 * `status=atrasados` (Pedidos Ativos) NÃO é status do banco: cai em
 * status null + aba abertos, e quem filtra o atraso é a página via
 * isLateOrder (active-view) — listOrders nunca recebe valor inválido.
 */
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Teto do período filtrável: um ano (barra "Ano" do dashboard). */
export const MAX_ORDER_DATE_RANGE_DAYS = 366;

function isRealDateKey(key: string | undefined): key is string {
  if (!key || !DATE_KEY_RE.test(key)) return false;
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Período `de`/`fim` validado: data real, início <= fim, até 366
 * dias. Um lado só = aquele dia. Inválido = sem filtro de data
 * (padrão de sempre), nunca lista vazia sem explicação.
 */
export function parseOrderDateRange(
  de?: string,
  fim?: string,
): { dateFrom: string; dateTo: string } | null {
  const from = isRealDateKey(de) ? de : isRealDateKey(fim) ? fim : null;
  const to = isRealDateKey(fim) ? fim : isRealDateKey(de) ? de : null;
  if (!from || !to || from > to) return null;
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  if (days > MAX_ORDER_DATE_RANGE_DAYS) return null;
  return { dateFrom: from, dateTo: to };
}

export function parseOrderListParams(params: {
  aba?: string;
  status?: string;
  tipo?: string;
  q?: string;
  de?: string;
  fim?: string;
  bloco?: string;
}): OrderListFilter {
  const status = ALL_STATUSES.includes(params.status as OrderStatus)
    ? (params.status as OrderStatus)
    : null;
  const group: OrderGroup =
    status !== null
      ? groupForStatus(status)
      : params.status === "atrasados"
        ? "abertos"
        : params.aba === "fechados"
          ? "fechados"
          : "abertos";
  const range = parseOrderDateRange(params.de, params.fim);
  const block = params.bloco !== undefined && /^[0-7]$/.test(params.bloco)
    ? Number(params.bloco)
    : undefined;
  return {
    group,
    status,
    fulfillment: ALL_FULFILLMENTS.includes(params.tipo as Fulfillment)
      ? (params.tipo as Fulfillment)
      : null,
    query: (params.q ?? "").slice(0, 80).trim(),
    // Só entram no objeto quando válidos: sem período, o filtro é
    // exatamente o de sempre.
    ...(range ? { dateFrom: range.dateFrom, dateTo: range.dateTo } : {}),
    ...(range && block !== undefined ? { hourBlock: block } : {}),
  };
}

/**
 * Monta a URL da lista preservando busca/filtro (chips e abas).
 * `lateOnly` vira `status=atrasados` (só sem status real: os dois
 * filtros não coexistem na URL).
 */
export function orderListHref(filter: Partial<OrderListFilter> & { lateOnly?: boolean }): string {
  const params = new URLSearchParams();
  if (filter.group === "fechados" && !filter.status) params.set("aba", "fechados");
  if (filter.status) params.set("status", filter.status);
  else if (filter.lateOnly) params.set("status", "atrasados");
  if (filter.fulfillment) params.set("tipo", filter.fulfillment);
  if (filter.dateFrom && filter.dateTo) {
    params.set("de", filter.dateFrom);
    params.set("fim", filter.dateTo);
    if (filter.hourBlock !== undefined) params.set("bloco", String(filter.hourBlock));
  }
  if (filter.query?.trim()) params.set("q", filter.query.trim());
  const qs = params.toString();
  return qs ? `/manager/orders?${qs}` : "/manager/orders";
}

/* ---------------- lista x detalhe (telefone) ---------------- */

/**
 * O que o card da LISTA recebe: tudo menos o telefone do cliente.
 * O telefone só existe no detalhe expandido do pedido — nem como
 * campo escondido do objeto da lista (teste estrutural cobre).
 */
export type OrderListItem = Omit<OrderWithItems, "customer_contact">;

export function toOrderListItem(order: OrderWithItems): OrderListItem {
  const { customer_contact: _phoneOnlyInDetail, ...listItem } = order;
  return listItem;
}
