// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL, formatDate, formatDateTime } from "@/lib/format";
import { listLatestOrderIssues, listOrders, RANGED_ORDERS_LIMIT } from "@/modules/orders/service";
import { addDaysKey, appDateKeyStartUtc } from "@/modules/dashboard/dashboard";
import { ORDER_ISSUE_LABELS } from "@/modules/orders/customer";
import type { OrderIssue } from "@/modules/orders/types";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  type OrderStatus,
} from "@/modules/orders/types";
import {
  filterOrders,
  groupOrders,
  hasOrderDateFilter,
  orderListHref,
  parseOrderListParams,
  toOrderListItem,
  GROUP_STATUSES,
  type OrderListFilter,
  type OrderListItem,
} from "@/modules/orders/list-view";
import { OrdersAutoRefresh } from "@/modules/orders/components/OrdersAutoRefresh";
import { openOrdersSignature } from "@/modules/orders/polling";
import { ManagerCancelOrder } from "@/modules/orders/components/ManagerCancelOrder";
import { PaymentSheet } from "@/modules/orders/components/PaymentSheet";
import { QuickActions } from "@/modules/orders/components/QuickActions";
import { ReceiptPrint } from "@/modules/orders/components/ReceiptPrint";
import {
  countLateOrders,
  countOpenByChannel,
  elapsedMinutes,
  formatElapsed,
  isLateOrder,
  isLateStatusParam,
  lateThresholdMinutes,
  openTableOrders,
  orderCardAnchorId,
  quickActionAccess,
  ORDER_CHANNEL_TABS,
} from "@/modules/orders/active-view";
import { canRegisterPayment } from "@/modules/orders/payment";
import { parseOrderSettings } from "@/modules/orders/pricing";
import { getTenantSettings } from "@/modules/branding/service";
import { operateOrderAction, reassignOrderAction } from "@/app/(manager)/manager/orders/actions";
import type { MemberRole } from "@/lib/auth/roles";
import {
  allowedOrderActions,
  nextStepLabel,
  ORDER_ACTION_LABELS,
  type OrderAction,
} from "@/modules/orders/operation";
import {
  placeVisualForOrder,
  toVisualCheckItems,
  type OrderVisuals,
} from "@/modules/orders/order-visual";
import { loadOrderVisuals } from "@/modules/orders/visual-service";
import {
  ItemCheckList,
  ItemThumbStrip,
  PlacePhoto,
} from "@/modules/orders/components/OrderVisuals";
import { listTeamMembers } from "@/modules/team/service";
import { AVAILABILITY_LABELS, deliveryRoleFor, type TeamMember } from "@/modules/team/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

/** Rótulos curtos dos chips de status dentro de cada aba. */
const STATUS_CHIP_LABELS: Record<OrderStatus, string> = {
  received: "Novo",
  accepted: "Aceitos",
  preparing: "Preparando",
  ready: "Pronto",
  completed: "Concluídos",
  cancelled: "Cancelados",
};

const BUTTON_ACTIONS: OrderAction[] = [
  "accept",
  "prepare",
  "ready",
  "accept_assignment",
  "take_ready",
  "complete",
  "nudge",
  "decline_assignment",
];

/** Faixa lateral por status: a fila se lê pela cor antes do texto. */
const STATUS_STRIPE: Record<OrderStatus, string> = {
  received: "border-l-[var(--kg-status-new-dot)]",
  accepted: "border-l-[var(--kg-border-strong)]",
  preparing: "border-l-[var(--kg-status-prep-dot)]",
  ready: "border-l-[var(--kg-status-ready-dot)]",
  completed: "border-l-[var(--kg-border-strong)]",
  cancelled: "border-l-[var(--kg-danger)]",
};

const STATUS_BADGE: Record<OrderStatus, string> = {
  received: "bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]",
  accepted: "bg-[var(--kg-status-info-bg)] text-[var(--kg-status-info-fg)]",
  preparing: "bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]",
  ready: "bg-[var(--kg-status-ready-bg)] text-[var(--kg-status-ready-fg)]",
  completed: "bg-[var(--kg-surface-2)] text-[var(--kg-text)]",
  cancelled: "bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]",
};

function chipClass(active: boolean): string {
  return `kg-chip min-h-11 shrink-0 whitespace-nowrap px-3.5 ${active ? "kg-active" : "border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]"}`;
}

/**
 * Card da LISTA: recebe OrderListItem (sem telefone — ver
 * toOrderListItem). O telefone chega separado e só é renderizado
 * dentro de "Detalhes do pedido", nunca exposto na lista. Idem a
 * conferência visual (miniaturas + foto da mesa/área), com uma
 * exceção: retirada pronta mostra tira compacta fora do detalhe.
 */
function OrderCard({
  order,
  customerContact,
  members,
  role,
  memberId,
  canReassign,
  nowMs,
  lateThreshold,
  storeName,
  canPay,
  issue,
  visuals,
}: {
  order: OrderListItem;
  customerContact: string | null;
  members: TeamMember[];
  role: MemberRole;
  memberId: string;
  canReassign: boolean;
  /** Agora do servidor: tempo decorrido calculado na renderização. */
  nowMs: number;
  lateThreshold: number;
  storeName: string;
  canPay: boolean;
  /** Relato de problema do cliente (só dono/gerente/atendente veem). */
  issue: OrderIssue | null;
  /** Fotos de itens/mesas/áreas carregadas uma vez na página; null = sem visual, lista intacta. */
  visuals: OrderVisuals | null;
}) {
  const assignee = order.assigned_member_id
    ? members.find((m) => m.id === order.assigned_member_id)
    : null;
  const neededRole = deliveryRoleFor(order.fulfillment);
  const candidates = neededRole
    ? members.filter((m) => m.role === neededRole && m.status === "active")
    : [];
  const isNew = order.status === "received";
  const actions = allowedOrderActions(role, order, memberId);
  const phoneDigits = (customerContact ?? "").replace(/\D/g, "");
  const isOpen = order.status !== "completed" && order.status !== "cancelled";
  const elapsed = elapsedMinutes(order.created_at, nowMs);
  const late = isLateOrder(order, nowMs, lateThreshold);
  // Conferência visual (Etapa 4): miniaturas e foto da mesa/área só
  // no detalhe — exceção é a retirada pronta, com tira compacta fora
  // do detalhe para quem entrega no balcão conferir rápido.
  const checkItems = visuals ? toVisualCheckItems(order.items, visuals) : [];
  const place =
    visuals && order.fulfillment === "table" ? placeVisualForOrder(order, visuals) : null;
  // Área em destaque no título (negrito do PlacePhoto); rótulo da mesa
  // e o aviso de mesa manual vão no subtítulo.
  const placeTitle = place?.areaName
    ? `Mesa ${order.table_number ?? "?"} — área ${place.areaName}`
    : `Mesa ${order.table_number ?? "?"}`;
  const placeSubtitle =
    [
      place?.tableLabel,
      order.table_selection === "manual"
        ? "mesa escolhida pelo cliente — conferir no salão"
        : null,
    ]
      .filter(Boolean)
      .join(" · ") || null;
  const isPickupReady = order.status === "ready" && order.fulfillment === "pickup";
  const hasSummary = Boolean(
    order.customer_name ||
      (order.fulfillment === "delivery" && order.delivery_address) ||
      (order.status === "ready" && order.fulfillment !== "pickup"),
  );
  return (
    <div id={orderCardAnchorId(order.id)} className="min-w-0 scroll-mt-24">
    <Card className={`border-l-4 ${STATUS_STRIPE[order.status]} ${isNew ? "ring-2 ring-[var(--kg-status-new-dot)]" : ""}`}>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="kg-section-title break-words">
            {order.short_code ?? "Pedido"}{" "}
            <span className={`kg-badge ml-1 align-middle ${STATUS_BADGE[order.status]}`}>
              {ORDER_STATUS_LABELS[order.status]}
            </span>
          </p>
          <p className="mt-2 flex w-fit max-w-full break-words rounded-2xl kg-active px-3.5 py-1.5 text-base font-extrabold tracking-wide">
            {order.fulfillment === "table"
              ? `MESA ${order.table_number ?? "?"} — entregar na mesa${order.table_selection === "manual" ? " (mesa escolhida pelo cliente — conferir)" : ""}`
              : order.fulfillment === "delivery"
                ? "DELIVERY"
                : "RETIRADA NO BALCÃO"}
          </p>
          <p className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium text-[var(--kg-muted)]">
            <span>{formatDateTime(order.created_at)}</span>
            {isOpen && (
              <span
                className={`kg-badge ${late ? "bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]" : "bg-[var(--kg-surface-2)] text-[var(--kg-text)]"}`}
              >
                {late ? `Atrasado · há ${formatElapsed(elapsed)}` : `há ${formatElapsed(elapsed)}`}
              </span>
            )}
          </p>
        </div>
        <p className="shrink-0 text-xl font-extrabold tabular-nums tracking-tight text-[var(--kg-text)] sm:text-2xl">{formatBRL(order.total_cents)}</p>
      </div>

      {issue && (
        <p
          className="mt-2.5 break-words rounded-xl border border-[var(--kg-status-late-fg)] bg-[var(--kg-status-late-bg)] px-3.5 py-2.5 text-base font-bold text-[var(--kg-status-late-fg)]"
          role="alert"
        >
          Problema relatado pelo cliente: {ORDER_ISSUE_LABELS[issue.category]}
          {issue.message ? ` — ${issue.message}` : ""} ({formatDateTime(issue.reported_at)})
        </p>
      )}

      <ul className="mt-2.5 flex min-w-0 flex-col gap-1.5 border-t border-[var(--kg-border)] pt-2.5 text-base">
        {order.items.map((item) => (
          <li key={item.id} className="min-w-0 break-words">
            <span className="break-words font-semibold">
              {item.quantity}x {item.product_name ?? "Item"}
            </span>{" "}
            <span className="text-[var(--kg-muted)]">
              ({formatBRL((item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity)})
            </span>
            {item.addons.map((a) => (
              <p key={a.id} className="break-words pl-4 text-sm text-[var(--kg-muted)]">
                + {a.addon_name ?? "Adicional"}
                {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
              </p>
            ))}
            {item.note && <p className="break-words pl-4 text-sm font-semibold italic text-[var(--kg-status-new-fg)]">Obs.: {item.note}</p>}
          </li>
        ))}
      </ul>

      {hasSummary && (
      <dl className="mt-2.5 grid min-w-0 gap-x-6 gap-y-1.5 break-words border-t border-[var(--kg-border)] pt-2.5 text-base leading-relaxed text-[var(--kg-text)] sm:grid-cols-2">
        {order.customer_name && (
          <div>
            Cliente: <strong>{order.customer_name}</strong>
          </div>
        )}
        {order.fulfillment === "delivery" && order.delivery_address && (
          <div>
            Endereço: <strong>{order.delivery_address}</strong>
            {order.address_reference ? ` (${order.address_reference})` : ""}
            {order.delivery_zone_name ? (
              <> · Zona: <strong>{order.delivery_zone_name}</strong></>
            ) : null}
          </div>
        )}
        {order.status === "ready" && order.fulfillment !== "pickup" && (
          <div>
            {assignee ? (
              <>
                Responsável: <strong>{assignee.display_name ?? assignee.invited_email ?? "Equipe"}</strong>
                {order.delivery_started_at ? " · já saiu para entregar" : " · aguardando sair"}
              </>
            ) : (
              <strong className="text-[var(--kg-status-new-fg)]">
                Aguardando {neededRole === "waiter" ? "garçom" : "entregador"} disponível
              </strong>
            )}
          </div>
        )}
      </dl>
      )}

      {/* Retirada pronta: aviso + tira compacta de miniaturas fora do
          detalhe, para conferência rápida de quem entrega no balcão. */}
      {isPickupReady && (
        <div className="mt-2.5 min-w-0 rounded-xl border border-[var(--kg-status-ready-dot)] bg-[var(--kg-status-ready-bg)] px-3.5 py-2.5 text-[var(--kg-status-ready-fg)]">
          <p className="break-words text-base font-bold">
            Cliente avisado: pronto para retirar no balcão.
          </p>
          {checkItems.length > 0 && (
            <div className="mt-2 min-w-0">
              <p className="mb-1.5 text-sm font-bold">Confira os itens antes de entregar:</p>
              <ItemThumbStrip items={checkItems} />
            </div>
          )}
        </div>
      )}

      {/* Detalhe: telefone, pagamento, observações e avaliação só aqui. */}
      <details className="mt-2.5 min-w-0 rounded-xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3.5">
        <summary className="flex min-h-11 cursor-pointer items-center text-base font-bold text-[var(--kg-text)]">
          Detalhes do pedido
        </summary>
        <dl className="grid min-w-0 gap-x-6 gap-y-1.5 break-words pb-3 text-base leading-relaxed text-[var(--kg-text)] sm:grid-cols-2">
          <div>
            Telefone do cliente:{" "}
            {customerContact ? (
              phoneDigits.length >= 8 ? (
                <a href={`tel:${phoneDigits}`} className="font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-2">
                  {customerContact}
                </a>
              ) : (
                <strong>{customerContact}</strong>
              )
            ) : (
              <span className="text-[var(--kg-muted)]">não informado</span>
            )}
          </div>
          <div>
            Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong>
            {order.delivery_fee_cents > 0 ? ` · taxa ${formatBRL(order.delivery_fee_cents)}` : ""}
            {` · subtotal ${formatBRL(order.subtotal_cents)}`}
            {order.discount_cents > 0
              ? ` · cupom ${order.coupon_code ?? ""} -${formatBRL(order.discount_cents)}`
              : ""}
          </div>
          {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
          {order.status === "cancelled" && (
            <div className="text-[var(--kg-status-late-fg)]">
              Cancelado{" "}
              {order.cancelled_by === "customer"
                ? "pelo cliente"
                : order.cancelled_by === "restaurant"
                  ? "pelo restaurante"
                  : ""}
              {order.cancel_reason ? ` · motivo: ${order.cancel_reason}` : ""}
            </div>
          )}
          {order.rating !== null && order.rating !== undefined && (
            <div>
              Avaliação do cliente:{" "}
              <span className="text-[var(--kg-status-new-fg)]" aria-label={`${order.rating} de 5 estrelas`}>
                {"★".repeat(order.rating)}
                <span className="text-[var(--kg-faint)]">{"★".repeat(5 - order.rating)}</span>
              </span>
              {order.rating_comment ? <span className="italic"> — &ldquo;{order.rating_comment}&rdquo;</span> : null}
            </div>
          )}
        </dl>

        {/* Conferência visual só no detalhe: foto da mesa/área (toque
            amplia, área em destaque) e itens com miniatura, sem
            poluir a lista. Sem visuals, a seção some e nada quebra. */}
        {visuals && (checkItems.length > 0 || order.fulfillment === "table") && (
          <section
            aria-label="Conferência visual do pedido"
            className="min-w-0 border-t border-[var(--kg-border)] pb-3 pt-3"
          >
            <h3 className="text-base font-extrabold text-[var(--kg-text)]">Conferência visual</h3>
            {order.fulfillment === "table" && (
              <div className="mt-2 min-w-0">
                <PlacePhoto
                  photoUrl={place?.photoUrl ?? null}
                  title={placeTitle}
                  subtitle={placeSubtitle}
                />
              </div>
            )}
            {checkItems.length > 0 && (
              <div className="mt-2.5 min-w-0">
                <ItemCheckList items={checkItems} />
              </div>
            )}
          </section>
        )}
      </details>

      {/* Pagamento em um toque (dono/gerente/atendente) + cupom
          térmico (qualquer papel do painel: é leitura do pedido). */}
      <div className="mt-3 flex min-w-0 flex-wrap items-stretch gap-2.5">
        {canPay && order.status !== "cancelled" && (
          <PaymentSheet
            orderId={order.id}
            shortCode={order.short_code}
            totalCents={order.total_cents}
            currentPaymentLabel={order.payment_method ? PAYMENT_LABELS[order.payment_method] : null}
          />
        )}
        <ReceiptPrint storeName={storeName} order={order} />
      </div>

      {order.status !== "completed" && order.status !== "cancelled" && (
        <p className="mt-2.5 break-words rounded-xl border border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] px-3.5 py-2.5 text-base font-bold text-[var(--kg-status-new-fg)]">
          {nextStepLabel(order, assignee?.display_name ?? assignee?.invited_email ?? null)}
        </p>
      )}
      {actions.length > 0 && (
        <div className="mt-3 flex min-w-0 flex-wrap items-stretch gap-2.5">
          {BUTTON_ACTIONS.filter((a) => actions.includes(a)).map((action) => (
            <form key={action} action={operateOrderAction} className="min-w-0 flex-1 basis-40">
              <input type="hidden" name="order_id" value={order.id} />
              <input type="hidden" name="action" value={action} />
              <input type="hidden" name="back_to" value="/manager/orders" />
              <Button
                type="submit"
                className="min-h-12 w-full whitespace-normal break-words px-4 text-base"
                variant={action === "decline_assignment" || action === "nudge" ? "secondary" : "primary"}
              >
                {action === "accept_assignment"
                  ? role === "courier"
                    ? "Aceitar e indo entregar"
                    : "Aceitar e indo levar"
                  : action === "complete" && order.fulfillment === "pickup"
                    ? "Entregue no balcão"
                    : ORDER_ACTION_LABELS[action]}
              </Button>
            </form>
          ))}
          {actions.includes("cancel") && (
            <ManagerCancelOrder orderId={order.id} shortCode={order.short_code} />
          )}
        </div>
      )}
      {order.status === "ready" && neededRole && canReassign && !order.delivery_started_at && (
        <form action={reassignOrderAction} className="mt-3 flex min-w-0 flex-wrap items-end gap-2">
          <input type="hidden" name="order_id" value={order.id} />
          <label className="kg-label min-w-0 flex-1 basis-48">
            {neededRole === "waiter" ? "Garçom responsável" : "Entregador responsável"}
            <select
              name="member_id"
              defaultValue={order.assigned_member_id ?? ""}
              className="kg-input"
            >
              <option value="">Aguardando (sem responsável)</option>
              {candidates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name ?? m.invited_email ?? "Equipe"} ({AVAILABILITY_LABELS[m.availability]})
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary" className="min-h-12 shrink-0 px-5 text-base">
            Reatribuir
          </Button>
        </form>
      )}
    </Card>
    </div>
  );
}

/**
 * FOOD MANAGER - Pedidos Ativos.
 * Abas por canal real (Mesas/Delivery/Retirada, sem "Comandas" —
 * não existe) com contador de abertos do conjunto carregado, acesso
 * claro a Fechados, chips de status (Todos/Novo/Aceitos/Preparando/
 * Pronto/Atrasados), grade compacta de mesas e busca. Atrasado =
 * aberto esperando além do limiar: etaMinutes das configurações de
 * pedidos quando configurado, senão LATE_AFTER_MINUTES (30 min) —
 * ver active-view. `status=atrasados` nunca vai ao banco: o parse
 * devolve status null e o filtro roda sobre a lista carregada.
 * Contadores só aparecem sem filtro de status (carga completa
 * abertos+fechados); com status, a carga é só daquele status e
 * contar seria mentira. Polling leve, alerta global, ações por
 * papel, cancelamento com modal e reatribuição intactos; telefone
 * só no detalhe.
 */
export default async function ManagerOrdersPage({
  searchParams,
}: {
  searchParams: { aba?: string; status?: string; tipo?: string; q?: string; de?: string; fim?: string; bloco?: string; error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const filter: OrderListFilter = parseOrderListParams(searchParams);
  const lateOnly = isLateStatusParam(searchParams.status);
  const nowMs = Date.now();
  // Período vindo de métrica (barra/canal/estatística): limita a
  // consulta no banco nas meias-noites do fuso do app.
  const dateRange = hasOrderDateFilter(filter)
    ? {
        fromIso: appDateKeyStartUtc(filter.dateFrom!).toISOString(),
        toIso: appDateKeyStartUtc(addDaysKey(filter.dateTo!, 1)).toISOString(),
      }
    : null;
  const dateParams = { dateFrom: filter.dateFrom, dateTo: filter.dateTo, hourBlock: filter.hourBlock };

  let orders: Awaited<ReturnType<typeof listOrders>> = [];
  let loadError: string | null = null;
  try {
    // Sem status: abertos + fechados recentes numa carga (abas com
    // contagem real). Com status: a lista daquele status, como antes.
    // Atrasados tem status null aqui — nunca valor inválido ao banco.
    orders = await listOrders(client, manager.tenantId, filter.status, dateRange);
  } catch {
    loadError =
      "Não foi possível carregar os pedidos agora. Recarregue a página em alguns instantes.";
  }
  const members = await listTeamMembers(client, manager.tenantId).catch(() => [] as TeamMember[]);
  // Uma linha leve (tenant_settings) para o limiar de atraso real do
  // restaurante; falha ou ausência cai no padrão de 30 min.
  const tenantSettings = await getTenantSettings(client, manager.tenantId).catch(() => null);
  const lateThreshold = lateThresholdMinutes(parseOrderSettings(tenantSettings?.menu_options).etaMinutes);

  const canReassign = ["owner", "manager", "staff"].includes(manager.role);
  // Relatos de problema do cliente: destaque só para quem resolve
  // (dono/gerente/atendente); falha vira mapa vazio, sem derrubar.
  const orderIssues = canReassign
    ? await listLatestOrderIssues(client, manager.tenantId, orders.map((o) => o.id))
    : new Map();
  // Fotos de itens/mesas/áreas uma vez para a lista inteira; o
  // serviço já é tolerante a falha e o catch garante que visual
  // nenhum trava a fila de pedidos.
  const visuals = await loadOrderVisuals(client, manager.tenantId).catch(() => null);
  const canPay = canRegisterPayment(manager.role);
  const quickAccess = quickActionAccess(manager.role);
  const grouped = groupOrders(orders);
  const filtered = filterOrders(orders, filter);
  const visible = lateOnly
    ? filtered.filter((order) => isLateOrder(order, nowMs, lateThreshold))
    : filtered;
  const newCount = orders.filter((o) => o.status === "received").length;
  const fullLoad = filter.status === null;
  const channelCounts = countOpenByChannel(orders);
  const lateCount = countLateOrders(orders, nowMs, lateThreshold);
  const hasSearchOrFilter = Boolean(filter.query || filter.fulfillment || filter.status || lateOnly || dateRange);
  const isClosedTab = filter.group === "fechados";
  const groupLabel = isClosedTab
    ? "Pedidos fechados"
    : lateOnly
      ? "Pedidos atrasados"
      : filter.fulfillment === "table"
        ? "Mesas com pedido aberto"
        : filter.fulfillment === "delivery"
          ? "Delivery em aberto"
          : filter.fulfillment === "pickup"
            ? "Retirada em aberto"
            : "Pedidos ativos";
  const tableGrid =
    !isClosedTab && filter.fulfillment === "table" ? openTableOrders(visible) : [];

  const channelTabClass = (active: boolean) =>
    `flex min-h-12 min-w-0 flex-col items-center justify-center break-words rounded-xl border px-1.5 py-2 text-center text-sm font-extrabold leading-tight transition-colors sm:text-base ${
      active
        ? "kg-active"
        : "border-transparent bg-[var(--kg-surface)] text-[var(--kg-text)]"
    }`;

  return (
    <div className={`${pageIdentityClass("queue")} flex min-w-0 flex-col gap-3`}>
      <IdentityHeader
        identity="queue"
        title="Pedidos ativos"
        subtitle="Mesas, delivery e retirada em operação; concluídos e cancelados em Fechados."
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {newCount > 0 && (
            <p
              className="max-w-full break-words rounded-full bg-[var(--kg-status-new-bg)] px-3.5 py-2 text-center text-sm font-extrabold text-[var(--kg-status-new-fg)]"
              role="status"
            >
              {newCount} {newCount === 1 ? "novo" : "novos"} aguardando aceite
            </p>
          )}
          <QuickActions
            menuPath={`/menu/${manager.tenant.slug}`}
            showQr={quickAccess.qr}
            showKitchen={quickAccess.kitchen}
          />
        </div>
      </IdentityHeader>

      {/* Som numa linha discreta, sem cartão dentro de cartão. */}
      <OrdersAutoRefresh
        tenantId={manager.tenantId}
        orderIds={orders.map((o) => o.id)}
        newOrderIds={orders.filter((o) => o.status === "received").map((o) => o.id)}
        initialSignature={filter.status === null ? openOrdersSignature(orders, Date.now()) : null}
      />

      {searchParams.saved === "1" && <div className="kg-alert-ok" role="status">Pedido atualizado.</div>}
      {searchParams.saved === "nudged" && <div className="kg-alert-ok" role="status">Cozinha e atendimento avisados.</div>}
      {searchParams.saved === "payment" && <div className="kg-alert-ok" role="status">Pagamento registrado.</div>}
      {searchParams.error && (
        <div className="kg-alert-error" role="alert">
          {searchParams.error === "transition"
            ? "Essa mudança de status não é permitida a partir do estado atual."
            : searchParams.error === "role"
              ? "Sua função não pode fazer essa ação aqui. Use a sua tela de operação."
              : "Não foi possível atualizar o pedido. Tente de novo."}
        </div>
      )}
      {loadError && <div className="kg-alert-warn" role="alert">{loadError}</div>}

      {dateRange && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3.5 py-2.5" role="status">
          <p className="min-w-0 break-words text-base font-semibold text-[var(--kg-text)]">
            Período: {formatDate(filter.dateFrom!)}
            {filter.dateTo !== filter.dateFrom ? ` a ${formatDate(filter.dateTo!)}` : ""}
            {filter.hourBlock !== undefined
              ? `, das ${filter.hourBlock * 3}h às ${(filter.hourBlock * 3 + 3) % 24}h`
              : ""}{" "}
            (horário de Brasília) · até {RANGED_ORDERS_LIMIT} pedidos mais recentes do período.
          </p>
          <Link
            href={orderListHref({
              group: filter.group,
              status: filter.status,
              lateOnly,
              fulfillment: filter.fulfillment,
              query: filter.query,
            })}
            className="kg-btn-secondary inline-flex min-h-11 shrink-0 items-center rounded-full px-4 py-2 text-base font-bold"
          >
            Limpar período
          </Link>
        </div>
      )}

      {/* Abas por canal real + Fechados. Contador = abertos do
          conjunto carregado (só na carga completa). */}
      <nav
        className="grid w-full min-w-0 grid-cols-5 gap-1 rounded-[var(--kg-radius-lg)] border border-[var(--kg-border)] bg-[var(--kg-surface)] p-1" style={{ boxShadow: "var(--kg-shadow)" }}
        aria-label="Canal do pedido"
      >
        <Link
          href={orderListHref({
            group: "abertos",
            status: isClosedTab ? null : filter.status,
            lateOnly: !isClosedTab && lateOnly,
            fulfillment: null,
            query: filter.query,
            ...dateParams,
          })}
          aria-current={!isClosedTab && filter.fulfillment === null ? "page" : undefined}
          className={channelTabClass(!isClosedTab && filter.fulfillment === null)}
        >
          <span className="break-words text-xs sm:text-base">Todos</span>
          {fullLoad && <span className="text-xs font-bold leading-tight opacity-80">{channelCounts.total} abertos</span>}
        </Link>
        {ORDER_CHANNEL_TABS.map((channel) => (
          <Link
            key={channel.value}
            href={orderListHref({
              group: "abertos",
              status: isClosedTab ? null : filter.status,
              lateOnly: !isClosedTab && lateOnly,
              fulfillment: channel.value,
              query: filter.query,
              ...dateParams,
            })}
            aria-current={!isClosedTab && filter.fulfillment === channel.value ? "page" : undefined}
            className={channelTabClass(!isClosedTab && filter.fulfillment === channel.value)}
          >
            <span className="break-words text-xs sm:text-base">{channel.label}</span>
            {fullLoad && (
              <span className="text-xs font-bold leading-tight opacity-80">{channelCounts[channel.value]} abertos</span>
            )}
          </Link>
        ))}
        <Link
          href={orderListHref({ group: "fechados", fulfillment: filter.fulfillment, query: filter.query, ...dateParams })}
          aria-current={isClosedTab ? "page" : undefined}
          className={channelTabClass(isClosedTab)}
        >
          <span className="break-words text-xs sm:text-base">Fechados</span>
          {fullLoad && <span className="text-xs font-bold leading-tight opacity-80">{grouped.fechados.length} recentes</span>}
        </Link>
      </nav>

      <form action="/manager/orders" method="get" className="flex w-full min-w-0 items-center gap-2" role="search">
        {isClosedTab && !filter.status && <input type="hidden" name="aba" value="fechados" />}
        {filter.status && <input type="hidden" name="status" value={filter.status} />}
        {!filter.status && lateOnly && <input type="hidden" name="status" value="atrasados" />}
        {filter.fulfillment && <input type="hidden" name="tipo" value={filter.fulfillment} />}
        {dateRange && <input type="hidden" name="de" value={filter.dateFrom} />}
        {dateRange && <input type="hidden" name="fim" value={filter.dateTo} />}
        {dateRange && filter.hourBlock !== undefined && <input type="hidden" name="bloco" value={filter.hourBlock} />}
        <label className="min-w-0 flex-1">
          <span className="sr-only">Buscar pedido por código, nome ou telefone</span>
          <Input
            name="q"
            type="search"
            defaultValue={filter.query}
            maxLength={80}
            placeholder="Código, nome ou telefone"
            className="min-h-12 w-full min-w-0"
          />
        </label>
        <Button type="submit" className="min-h-12 shrink-0 px-5 text-base">Buscar</Button>
        {filter.query && (
          <Link
            href={orderListHref({
              group: filter.group,
              status: filter.status,
              lateOnly,
              fulfillment: filter.fulfillment,
              ...dateParams,
            })}
            className={`${chipClass(false)} min-h-12`}
          >
            Limpar
          </Link>
        )}
      </form>
      <p className="-mt-1 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
        Busca nesta lista; o telefone só aparece em &ldquo;Detalhes do pedido&rdquo;.
      </p>

      {/* Chips de status numa rolagem horizontal CONTIDA: rola a
          fileira, nunca a página. */}
      <nav
        className="-my-1 flex w-full min-w-0 items-center gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Filtrar por status"
      >
        <span className="shrink-0 text-sm font-bold text-[var(--kg-muted)]" aria-hidden="true">Status</span>
        <Link
          href={orderListHref({ group: filter.group, fulfillment: filter.fulfillment, query: filter.query, ...dateParams })}
          aria-current={filter.status === null && !lateOnly ? "page" : undefined}
          className={chipClass(filter.status === null && !lateOnly)}
        >
          Todos
        </Link>
        {GROUP_STATUSES[filter.group].map((status) => (
          <Link
            key={status}
            href={orderListHref({ group: filter.group, status, fulfillment: filter.fulfillment, query: filter.query, ...dateParams })}
            aria-current={filter.status === status ? "page" : undefined}
            className={chipClass(filter.status === status)}
          >
            {STATUS_CHIP_LABELS[status]}
          </Link>
        ))}
        {!isClosedTab && (
          <Link
            href={orderListHref({
              group: "abertos",
              lateOnly: true,
              fulfillment: filter.fulfillment,
              query: filter.query,
              ...dateParams,
            })}
            aria-current={lateOnly ? "page" : undefined}
            className={chipClass(lateOnly)}
          >
            Atrasados{fullLoad ? ` (${lateCount})` : ""}
          </Link>
        )}
      </nav>
      {!isClosedTab && (
        <p className="-mt-1 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
          Atrasado: pedido aberto esperando há mais de {lateThreshold} min.
        </p>
      )}

      {tableGrid.length > 0 && (
        <section aria-label="Grade de mesas com pedido aberto" className="flex flex-col gap-2">
          <h2 className="kg-section-title">Mesas agora ({tableGrid.length})</h2>
          <div className="grid min-w-0 grid-cols-3 gap-2 sm:grid-cols-4">
            {tableGrid.map((order) => {
              const late = isLateOrder(order, nowMs, lateThreshold);
              return (
                <a
                  key={order.id}
                  href={`#${orderCardAnchorId(order.id)}`}
                  className={`flex min-h-24 min-w-0 flex-col items-center justify-center gap-1 break-words rounded-2xl border px-2 py-3 text-center ${
                    late
                      ? "border-[var(--kg-status-late-dot)] bg-[var(--kg-status-late-bg)] text-[var(--kg-status-late-fg)]"
                      : "border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]"
                  }`}
                >
                  <span className="text-xs font-bold uppercase tracking-wide opacity-80">Mesa</span>
                  <span className="text-3xl font-extrabold leading-none tabular-nums">
                    {order.table_number ?? "?"}
                  </span>
                  <span className={`kg-badge ${STATUS_BADGE[order.status]}`}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </span>
                  <span className="text-sm font-bold tabular-nums">
                    há {formatElapsed(elapsedMinutes(order.created_at, nowMs))}
                    {late ? " · atrasado" : ""}
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}

      <section aria-label={groupLabel} className="flex flex-col gap-3">
        <h2 className="kg-section-title">
          {groupLabel} ({visible.length})
        </h2>
        {visible.length === 0 && !loadError ? (
          <div className="kg-empty">
            {hasSearchOrFilter ? (
              <>
                <p className="text-base font-bold text-[var(--kg-text)]">Nenhum pedido encontrado com essa busca ou filtro.</p>
                <p className="mt-1">
                  {lateOnly
                    ? `Nenhum pedido aberto esperando há mais de ${lateThreshold} min neste canal.`
                    : "Confira o código, nome ou telefone, ou limpe a busca para ver a fila inteira."}
                </p>
                <p className="mt-3">
                  <Link href={orderListHref({ group: filter.group })} className={chipClass(false)}>
                    Limpar busca e filtros
                  </Link>
                </p>
              </>
            ) : isClosedTab ? (
              <>
                <p className="text-base font-bold text-[var(--kg-text)]">Nenhum pedido fechado recente.</p>
                <p className="mt-1">Pedidos concluídos e cancelados aparecem aqui, fora da fila de operação.</p>
              </>
            ) : (
              <>
                <p className="text-base font-bold text-[var(--kg-text)]">Nenhum pedido aberto agora.</p>
                <p className="mt-1">
                  Compartilhe o link do cardápio ou o QR Code das mesas para receber o primeiro. Quando
                  chegar, ele aparece aqui no topo da fila e apita.
                </p>
              </>
            )}
          </div>
        ) : (
          visible.map((order) => (
            <OrderCard
              key={order.id}
              order={toOrderListItem(order)}
              customerContact={order.customer_contact}
              members={members}
              role={manager.role}
              memberId={manager.member.id}
              canReassign={canReassign}
              nowMs={nowMs}
              lateThreshold={lateThreshold}
              storeName={manager.tenant.name}
              canPay={canPay}
              issue={orderIssues.get(order.id) ?? null}
              visuals={visuals}
            />
          ))
        )}
      </section>
      <p className="break-words text-sm text-[var(--kg-muted)]">
        Pagamento registrado; cobrança direta com o cliente.
      </p>
    </div>
  );
}
