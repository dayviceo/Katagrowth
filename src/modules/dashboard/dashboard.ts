/**
 * dashboard - logica PURA do Dashboard do dia (Sprint 3, Parte A).
 * Sem banco, sem Next: a pagina busca os dados reais do tenant e
 * esta camada decide os numeros exibidos. Regras honestas:
 * - "hoje" e o dia no fuso do app (America/Sao_Paulo), nunca UTC:
 *   pedido criado 02:00 UTC ainda e o dia anterior em Sao Paulo.
 * - receita e ticket medio contam SO pedidos concluidos de hoje;
 *   pedido aberto/cancelado nunca vira receita.
 * - pedidos abertos sao os de agora, de qualquer dia (um pedido de
 *   ontem ainda aberto continua pedindo acao), mais antigo primeiro.
 * - pendencia so aparece com fato real confirmado; fato desconhecido
 *   (consulta falhou / migration antiga) nao inventa pendencia.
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
  /** Mais vendidos de hoje (so concluidos), ate 5. */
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
 * Fatos crus das pendencias. `null` = nao foi possivel conferir
 * (consulta falhou): a pendencia correspondente NAO aparece, para o
 * dashboard nunca afirmar um problema que nao confirmou.
 */
export interface PendencyFacts {
  /** false = cardapio pausado (tenant_settings.menu_options.orders). */
  acceptingOrders: boolean | null;
  pendingInvites: { display_name: string | null; invited_email: string | null }[] | null;
  productsWithoutPhoto: { id: string; name: string }[] | null;
  unlinkedAddonGroups: { id: string; name: string }[] | null;
}

function nameList(names: string[]): string {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown} e mais ${names.length - 3}` : shown;
}

/** Produtos (ja filtrados: disponiveis, nao excluidos) sem nenhuma foto. */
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
 * cardapio pausado primeiro, depois convite, foto e adicional solto.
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
