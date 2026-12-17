/**
 * dashboard - logica PURA do Dashboard do dia (Sprint 3, Parte A).
 * Sem banco, sem Next: a página busca os dados reais do tenant e
 * esta camada decide os numeros exibidos. Regras honestas:
 * - "hoje" e o dia no fuso do app (America/Sao_Paulo), nunca UTC:
 *   pedido criado 02:00 UTC ainda e o dia anterior em Sao Paulo.
 * - receita e ticket medio contam SO pedidos concluidos de hoje;
 *   pedido aberto/cancelado nunca vira receita.
 * - pedidos abertos sao os de agora, de qualquer dia (um pedido de
 *   ontem ainda aberto continua pedindo ação), mais antigo primeiro.
 * - pendencia só aparece com fato real confirmado; fato desconhecido
 *   (consulta falhou / migration antiga) não inventa pendencia.
 */
import { APP_TIME_ZONE, dateKeyInAppTimeZone } from "@/lib/format";
import { OPEN_ORDER_STATUSES } from "@/modules/orders/polling";
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";

export interface DashboardOrderItem {
  product_name: string | null;
  quantity: number;
  unit_price_cents: number;
  addons: { price_cents: number }[];
}

export interface DashboardOrder {
  id: string;
  short_code: string | null;
  status: OrderStatus;
  fulfillment: Fulfillment;
  table_number: number | null;
  customer_name: string | null;
  total_cents: number;
  delivery_fee_cents?: number;
  created_at: string;
  items: DashboardOrderItem[];
}

export interface DaySummary {
  /** Dia de hoje no fuso do app (YYYY-MM-DD). */
  todayKey: string;
  /** Pedidos criados hoje (todos os status, inclusive cancelados). */
  ordersToday: number;
  completedToday: number;
  cancelledToday: number;
  /** Receita de hoje: somente pedidos concluidos criados hoje. */
  revenueCents: number;
  /** Ticket medio dos concluidos de hoje; 0 sem nenhum concluido. */
  ticketMedioCents: number;
  /** Abertos agora (qualquer dia), mais antigo primeiro. */
  openOrders: DashboardOrder[];
  /** Mais vendidos de hoje (só concluidos), até 5. */
  topProducts: { name: string; quantity: number; revenueCents: number }[];
  /** Nenhum pedido criado hoje: estado vazio honesto. */
  isEmptyDay: boolean;
}

const OPEN_STATUSES = new Set<string>(OPEN_ORDER_STATUSES);

/** Proximo passo operacional de um pedido aberto, em pt-BR direto. */
export function nextStepLabel(order: Pick<DashboardOrder, "status" | "fulfillment">): string {
  switch (order.status) {
    case "received":
      return "Aceitar o pedido";
    case "accepted":
      return "Começar o preparo";
    case "preparing":
      return "Marcar pronto quando sair";
    case "ready":
      if (order.fulfillment === "table") return "Levar para a mesa";
      if (order.fulfillment === "delivery") return "Sair para entrega";
      return "Entregar no balcão";
    case "completed":
      return "Concluído";
    case "cancelled":
      return "Cancelado";
  }
}

export function summarizeDay(orders: DashboardOrder[], now: Date): DaySummary {
  const todayKey = dateKeyInAppTimeZone(now);
  const createdToday = orders.filter(
    (o) => dateKeyInAppTimeZone(new Date(o.created_at)) === todayKey,
  );
  const completedToday = createdToday.filter((o) => o.status === "completed");
  const revenueCents = completedToday.reduce((n, o) => n + o.total_cents, 0);

  const productMap = new Map<string, { name: string; quantity: number; revenueCents: number }>();
  for (const order of completedToday) {
    for (const item of order.items) {
      const name = item.product_name ?? "Item sem nome";
      const line =
        (item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) *
        item.quantity;
      const cur = productMap.get(name) ?? { name, quantity: 0, revenueCents: 0 };
      cur.quantity += item.quantity;
      cur.revenueCents += line;
      productMap.set(name, cur);
    }
  }

  return {
    todayKey,
    ordersToday: createdToday.length,
    completedToday: completedToday.length,
    cancelledToday: createdToday.filter((o) => o.status === "cancelled").length,
    revenueCents,
    ticketMedioCents:
      completedToday.length > 0 ? Math.round(revenueCents / completedToday.length) : 0,
    openOrders: orders
      .filter((o) => OPEN_STATUSES.has(o.status))
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    topProducts: [...productMap.values()]
      .sort((a, b) => b.quantity - a.quantity || b.revenueCents - a.revenueCents)
      .slice(0, 5),
    isEmptyDay: createdToday.length === 0,
  };
}

/**
 * Instante UTC da meia-noite de hoje no fuso do app — limite inferior
 * enxuto da consulta "pedidos de hoje" (o filtro fino continua sendo
 * dateKeyInAppTimeZone no summarizeDay). Calculado pelo deslocamento
 * real do fuso, sem assumir UTC-3 fixo.
 */
export function startOfAppDayUtc(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const asIfUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  const offsetMs = asIfUtc - Math.floor(now.getTime() / 1000) * 1000;
  const midnightAsIfUtc = Date.UTC(get("year"), get("month") - 1, get("day"));
  return new Date(midnightAsIfUtc - offsetMs);
}

/* ---------------- pendencias reais ---------------- */

export type PendencyKind =
  | "not-accepting-orders"
  | "pending-invites"
  | "products-without-photo"
  | "unlinked-addon-groups";

export interface Pendency {
  kind: PendencyKind;
  title: string;
  detail: string;
  /** Link direto para a tela onde a pendencia se resolve. */
  href: string;
  actionLabel: string;
}

/**
 * Fatos crus das pendencias. `null` = não foi possível conferir
 * (consulta falhou): a pendencia correspondente NAO aparece, para o
 * dashboard nunca afirmar um problema que não confirmou.
 */
export interface PendencyFacts {
  /** false = cardápio pausado (tenant_settings.menu_options.orders). */
  acceptingOrders: boolean | null;
  pendingInvites: { display_name: string | null; invited_email: string | null }[] | null;
  productsWithoutPhoto: { id: string; name: string }[] | null;
  unlinkedAddonGroups: { id: string; name: string }[] | null;
}

function nameList(names: string[]): string {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown} e mais ${names.length - 3}` : shown;
}

/** Produtos (já filtrados: disponiveis, não excluidos) sem nenhuma foto. */
export function productsWithoutPhoto(
  products: { id: string; name: string }[],
  imageProductIds: Iterable<string>,
): { id: string; name: string }[] {
  const withPhoto = new Set(imageProductIds);
  return products.filter((p) => !withPhoto.has(p.id));
}

/** Grupos de adicionais sem vinculo com nenhum produto. */
export function unlinkedAddonGroups(
  groups: { id: string; name: string }[],
  linkedGroupIds: Iterable<string>,
): { id: string; name: string }[] {
  const linked = new Set(linkedGroupIds);
  return groups.filter((g) => !linked.has(g.id));
}

/**
 * Pendencias derivadas dos fatos, na ordem do que mais trava a venda:
 * cardápio pausado primeiro, depois convite, foto e adicional solto.
 */
export function derivePendencies(facts: PendencyFacts): Pendency[] {
  const pendencies: Pendency[] = [];

  if (facts.acceptingOrders === false) {
    pendencies.push({
      kind: "not-accepting-orders",
      title: "Cardápio pausado: não está aceitando pedidos",
      detail:
        "O cliente vê o cardápio, mas não consegue pedir. Reative em Configurações quando for abrir.",
      href: "/manager/settings",
      actionLabel: "Abrir configurações",
    });
  }

  if (facts.pendingInvites && facts.pendingInvites.length > 0) {
    const names = facts.pendingInvites.map(
      (i) => i.display_name ?? i.invited_email ?? "Funcionário convidado",
    );
    pendencies.push({
      kind: "pending-invites",
      title:
        facts.pendingInvites.length === 1
          ? "1 convite de equipe pendente"
          : `${facts.pendingInvites.length} convites de equipe pendentes`,
      detail: `${nameList(names)} ainda não entrou. Reenvie o link do convite pela tela Equipe.`,
      href: "/manager/team",
      actionLabel: "Ver equipe",
    });
  }

  if (facts.productsWithoutPhoto && facts.productsWithoutPhoto.length > 0) {
    const products = facts.productsWithoutPhoto;
    pendencies.push({
      kind: "products-without-photo",
      title:
        products.length === 1
          ? "1 produto sem foto"
          : `${products.length} produtos sem foto`,
      detail: `${nameList(products.map((p) => p.name))} aparece sem imagem no cardápio. Foto real ajuda o cliente a escolher.`,
      // Direto na tela do primeiro produto, onde a foto se envia.
      href: `/manager/catalog/products/${products[0].id}`,
      actionLabel: "Adicionar foto",
    });
  }

  if (facts.unlinkedAddonGroups && facts.unlinkedAddonGroups.length > 0) {
    const groups = facts.unlinkedAddonGroups;
    pendencies.push({
      kind: "unlinked-addon-groups",
      title:
        groups.length === 1
          ? "1 grupo de adicionais não vinculado"
          : `${groups.length} grupos de adicionais não vinculados`,
      detail: `${nameList(groups.map((g) => g.name))} não está em nenhum produto, então o cliente nunca vê esse extra. Vincule em Cardápio > Editar produto.`,
      href: "/manager/addons",
      actionLabel: "Ver adicionais",
    });
  }

  return pendencies;
}

/* ---------------- visao geral por periodo (rebrand fase 1) ---------------- */

export type DashboardPeriod = "today" | "week" | "month" | "year";
export const DASHBOARD_PERIODS: { value: DashboardPeriod; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
  { value: "year", label: "Ano" },
];

export function parseDashboardPeriod(value: string | undefined): DashboardPeriod {
  return value === "week" || value === "month" || value === "year" ? value : "today";
}

export function addDaysKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Instante UTC da meia-noite de uma data (YYYY-MM-DD) no fuso do
 * app — limite da consulta de pedidos por período (link de barra /
 * canal). Deslocamento real do fuso naquele dia, sem assumir UTC-3.
 */
export function appDateKeyStartUtc(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  // Meio-dia UTC do dia: o deslocamento do fuso ali é o do dia todo
  // (sem horário de verão no Brasil desde 2019; mesmo com ele, o
  // meio-dia está fora da janela de transição da madrugada).
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 12));
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(noonUtc);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const asIfUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  const offsetMs = asIfUtc - Math.floor(noonUtc.getTime() / 1000) * 1000;
  return new Date(Date.UTC(y, m - 1, d) - offsetMs);
}

/** Financeiro já no período exato (parâmetros reais: custom+start+end). */
export function financeRangeHref(startKey: string, endKey: string): string {
  const params = new URLSearchParams({ period: "custom", start: startKey, end: endKey });
  return `/manager/finance?${params.toString()}`;
}

/**
 * Pedidos concluídos do período (parâmetros reais da tela Pedidos:
 * status + de/fim + bloco/tipo opcionais). É o destino de barra,
 * canal e card de faturamento — a lista abre filtrada de verdade.
 */
export function completedOrdersHref(range: {
  startKey: string;
  endKey: string;
  hourBlock?: number | null;
  fulfillment?: Fulfillment | null;
}): string {
  const params = new URLSearchParams({
    status: "completed",
    de: range.startKey,
    fim: range.endKey,
  });
  if (range.hourBlock !== null && range.hourBlock !== undefined) {
    params.set("bloco", String(range.hourBlock));
  }
  if (range.fulfillment) params.set("tipo", range.fulfillment);
  return `/manager/orders?${params.toString()}`;
}

/** Intervalo de datas (inclusive, fuso do app) do periodo. */
export function dashboardPeriodRange(period: DashboardPeriod, now: Date): { start: string; end: string } {
  const today = dateKeyInAppTimeZone(now);
  if (period === "today") return { start: today, end: today };
  if (period === "week") return { start: addDaysKey(today, -6), end: today };
  if (period === "month") return { start: `${today.slice(0, 8)}01`, end: today };
  return { start: `${today.slice(0, 5)}01-01`, end: today };
}

export interface DashboardFinanceEntry {
  kind: "expense" | "income";
  entry_date: string;
  amount_cents: number;
}

/**
 * Barra do gráfico de faturamento, clicável: além do valor, carrega
 * pedidos concluídos do bloco e o período exato que ela representa
 * (dia/bloco/mês), para detalhar e filtrar Pedidos/Financeiro sem
 * inventar parâmetro.
 */
export interface PeriodBar {
  /** Rótulo curto sob a barra (ex.: "12h", "16", "dez"). */
  label: string;
  /** Rótulo completo do detalhe (ex.: "Hoje, das 12h às 15h"). */
  detailLabel: string;
  revenueCents: number;
  /** Pedidos concluídos no bloco (mesma base do valor). */
  orders: number;
  startKey: string;
  endKey: string;
  /** Bloco de 3h (só no período Hoje); null nos demais. */
  hourBlock: number | null;
}

export interface PeriodSummary {
  period: DashboardPeriod;
  startKey: string;
  endKey: string;
  orders: number;
  completed: number;
  cancelled: number;
  revenueCents: number;
  ticketMedioCents: number;
  /** So canais que existem no modelo: mesa, delivery, retirada. */
  channels: { fulfillment: Fulfillment; label: string; orders: number; revenueCents: number; sharePercent: number }[];
  deliveryFeesCents: number;
  deliveryOrders: number;
  topProducts: { name: string; quantity: number; revenueCents: number }[];
  /** Barras do grafico: hoje por bloco de 3h, semana/mes por dia, ano por mes. */
  bars: PeriodBar[];
  expensesCents: number;
  expenseEntriesCount: number;
  otherIncomeCents: number;
  /** Receita + outras receitas - despesas lancadas; null sem despesa lancada. */
  resultCents: number | null;
  isEmpty: boolean;
}

const CHANNEL_LABELS: Record<Fulfillment, string> = {
  table: "Mesa",
  delivery: "Delivery",
  pickup: "Retirada",
};

function hourInAppTimeZone(instant: Date): number {
  const part = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE, hour: "2-digit", hourCycle: "h23",
  }).formatToParts(instant).find((p) => p.type === "hour");
  return Number(part?.value ?? "0") % 24;
}

export function summarizePeriod(
  orders: DashboardOrder[],
  entries: DashboardFinanceEntry[],
  period: DashboardPeriod,
  now: Date,
): PeriodSummary {
  const { start, end } = dashboardPeriodRange(period, now);
  const inRange = (key: string) => key >= start && key <= end;
  const periodOrders = orders.filter((o) => inRange(dateKeyInAppTimeZone(new Date(o.created_at))));
  const completed = periodOrders.filter((o) => o.status === "completed");
  const revenueCents = completed.reduce((n, o) => n + o.total_cents, 0);

  const channels = (Object.keys(CHANNEL_LABELS) as Fulfillment[]).map((fulfillment) => {
    const list = completed.filter((o) => o.fulfillment === fulfillment);
    const revenue = list.reduce((n, o) => n + o.total_cents, 0);
    return {
      fulfillment,
      label: CHANNEL_LABELS[fulfillment],
      orders: list.length,
      revenueCents: revenue,
      sharePercent: revenueCents > 0 ? Math.round((revenue / revenueCents) * 100) : 0,
    };
  });

  const productMap = new Map<string, { name: string; quantity: number; revenueCents: number }>();
  for (const order of completed) {
    for (const item of order.items) {
      const name = item.product_name ?? "Item sem nome";
      const line = (item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity;
      const cur = productMap.get(name) ?? { name, quantity: 0, revenueCents: 0 };
      cur.quantity += item.quantity;
      cur.revenueCents += line;
      productMap.set(name, cur);
    }
  }

  let bars: PeriodBar[];
  if (period === "today") {
    bars = Array.from({ length: 8 }, (_, i) => ({
      label: `${i * 3}h`,
      detailLabel: `Hoje, das ${i * 3}h às ${(i * 3 + 3) % 24}h`,
      revenueCents: 0,
      orders: 0,
      startKey: start,
      endKey: end,
      hourBlock: i,
    }));
    for (const o of completed) {
      const bar = bars[Math.floor(hourInAppTimeZone(new Date(o.created_at)) / 3)];
      bar.revenueCents += o.total_cents;
      bar.orders += 1;
    }
  } else if (period === "year") {
    const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    const monthNames = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    const year = start.slice(0, 4);
    bars = months.map((label, i) => {
      const monthStart = `${year}-${String(i + 1).padStart(2, "0")}-01`;
      const nextMonth = i === 11 ? `${Number(year) + 1}-01-01` : `${year}-${String(i + 2).padStart(2, "0")}-01`;
      const monthEnd = addDaysKey(nextMonth, -1);
      return {
        label,
        detailLabel: `${monthNames[i]} de ${year}`,
        revenueCents: 0,
        orders: 0,
        startKey: monthStart,
        // Mês corrente/meses futuros não passam de hoje no filtro.
        endKey: monthEnd > end ? end : monthEnd,
        hourBlock: null,
      };
    });
    for (const o of completed) {
      const bar = bars[Number(dateKeyInAppTimeZone(new Date(o.created_at)).slice(5, 7)) - 1];
      bar.revenueCents += o.total_cents;
      bar.orders += 1;
    }
  } else {
    const weekdays = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
    bars = [];
    for (let key = start; key <= end; key = addDaysKey(key, 1)) {
      const [y, m, d] = key.split("-").map(Number);
      const weekday = weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      bars.push({
        label: key.slice(8, 10),
        detailLabel: `${weekday}, ${key.slice(8, 10)}/${key.slice(5, 7)}/${key.slice(0, 4)}`,
        revenueCents: 0,
        orders: 0,
        startKey: key,
        endKey: key,
        hourBlock: null,
      });
    }
    const index = new Map<string, number>();
    let i = 0;
    for (let key = start; key <= end; key = addDaysKey(key, 1)) index.set(key, i++);
    for (const o of completed) {
      const at = index.get(dateKeyInAppTimeZone(new Date(o.created_at)));
      if (at !== undefined) {
        bars[at].revenueCents += o.total_cents;
        bars[at].orders += 1;
      }
    }
  }

  const periodEntries = entries.filter((e) => inRange(e.entry_date));
  const expenseEntries = periodEntries.filter((e) => e.kind === "expense");
  const expensesCents = expenseEntries.reduce((n, e) => n + e.amount_cents, 0);
  const otherIncomeCents = periodEntries.filter((e) => e.kind === "income").reduce((n, e) => n + e.amount_cents, 0);
  const deliveryCompleted = completed.filter((o) => o.fulfillment === "delivery");

  return {
    period,
    startKey: start,
    endKey: end,
    orders: periodOrders.length,
    completed: completed.length,
    cancelled: periodOrders.filter((o) => o.status === "cancelled").length,
    revenueCents,
    ticketMedioCents: completed.length > 0 ? Math.round(revenueCents / completed.length) : 0,
    channels,
    deliveryFeesCents: deliveryCompleted.reduce((n, o) => n + (o.delivery_fee_cents ?? 0), 0),
    deliveryOrders: deliveryCompleted.length,
    topProducts: [...productMap.values()].sort((a, b) => b.quantity - a.quantity || b.revenueCents - a.revenueCents).slice(0, 5),
    bars,
    expensesCents,
    expenseEntriesCount: expenseEntries.length,
    otherIncomeCents,
    resultCents: expenseEntries.length > 0 ? revenueCents + otherIncomeCents - expensesCents : null,
    isEmpty: periodOrders.length === 0,
  };
}
