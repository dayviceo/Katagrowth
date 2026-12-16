// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/format";
import { listOrders } from "@/modules/orders/service";
import {
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  type OrderStatus,
  type OrderWithItems,
} from "@/modules/orders/types";
import { OrdersAutoRefresh } from "@/modules/orders/components/OrdersAutoRefresh";
import { ManagerCancelOrder } from "@/modules/orders/components/ManagerCancelOrder";
import { operateOrderAction, reassignOrderAction } from "@/app/(manager)/manager/orders/actions";
import type { MemberRole } from "@/lib/auth/roles";
import {
  allowedOrderActions,
  nextStepLabel,
  ORDER_ACTION_LABELS,
  type OrderAction,
} from "@/modules/orders/operation";
import { listTeamMembers } from "@/modules/team/service";
import { deliveryRoleFor, type TeamMember } from "@/modules/team/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const FILTERS: { value: OrderStatus | null; label: string }[] = [
  { value: null, label: "Todos" },
  { value: "received", label: "Novos" },
  { value: "accepted", label: "Aceitos" },
  { value: "preparing", label: "Preparando" },
  { value: "ready", label: "Prontos" },
  { value: "completed", label: "Concluidos" },
  { value: "cancelled", label: "Cancelados" },
];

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

/** Cores de status consistentes em todo o sistema (UX/UI 2026-12-16). */
const STATUS_BADGE: Record<OrderStatus, string> = {
  received: "bg-brand-600 text-white",
  accepted: "bg-sky-100 text-sky-900",
  preparing: "bg-amber-100 text-amber-900",
  ready: "bg-violet-100 text-violet-900",
  completed: "bg-ink-50 text-ink-600",
  cancelled: "bg-red-100 text-red-800",
};

function OrderCard({
  order,
  members,
  role,
  memberId,
  canReassign,
}: {
  order: OrderWithItems;
  members: TeamMember[];
  role: MemberRole;
  memberId: string;
  canReassign: boolean;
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
  return (
    <Card className={isNew ? "border-brand-500 ring-2 ring-brand-200" : ""}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="kg-section-title">
            {order.short_code ?? "Pedido"}{" "}
            <span className={`kg-badge ml-1 align-middle ${STATUS_BADGE[order.status]}`}>
              {ORDER_STATUS_LABELS[order.status]}
            </span>
          </p>
          <p className="mt-1 text-sm font-semibold">
            {order.fulfillment === "table"
              ? `MESA ${order.table_number ?? "?"} — entregar na mesa${order.table_selection === "manual" ? " (mesa escolhida pelo cliente — conferir)" : ""}`
              : order.fulfillment === "delivery"
                ? "DELIVERY"
                : "RETIRADA NO BALCAO"}
          </p>
          <p className="text-xs text-ink-500">{formatDateTime(order.created_at)}</p>
        </div>
        <p className="kg-section-title">{formatBRL(order.total_cents)}</p>
      </div>

      <ul className="mt-3 flex flex-col gap-2 border-t border-ink-50 pt-3 text-sm">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-semibold">
              {item.quantity}x {item.product_name ?? "Item"}
            </span>{" "}
            <span className="text-ink-600">
              ({formatBRL((item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity)})
            </span>
            {item.addons.map((a) => (
              <p key={a.id} className="pl-4 text-xs text-ink-600">
                + {a.addon_name ?? "Adicional"}
                {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
              </p>
            ))}
            {item.note && <p className="pl-4 text-xs font-medium italic text-amber-800">Obs.: {item.note}</p>}
          </li>
        ))}
      </ul>

      <dl className="mt-3 space-y-1 border-t border-ink-50 pt-3 text-sm text-ink-700">
        {order.customer_name && (
          <div>
            Cliente: <strong>{order.customer_name}</strong>
            {order.customer_contact ? ` · ${order.customer_contact}` : ""}
          </div>
        )}
        {order.fulfillment === "delivery" && order.delivery_address && (
          <div>
            Endereco: <strong>{order.delivery_address}</strong>
            {order.address_reference ? ` (${order.address_reference})` : ""}
          </div>
        )}
        <div>
          Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong>
          {order.delivery_fee_cents > 0 ? ` · taxa ${formatBRL(order.delivery_fee_cents)}` : ""}
          {` · subtotal ${formatBRL(order.subtotal_cents)}`}
        </div>
        {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
        {order.status === "ready" && order.fulfillment !== "pickup" && (
          <div>
            {assignee ? (
              <>
                Responsavel: <strong>{assignee.display_name ?? assignee.invited_email ?? "Equipe"}</strong>
                {order.delivery_started_at ? " · ja saiu para entregar" : " · aguardando sair"}
              </>
            ) : (
              <strong className="text-amber-700">
                Aguardando {neededRole === "waiter" ? "garcom" : "entregador"} disponivel
              </strong>
            )}
          </div>
        )}
        {order.status === "ready" && order.fulfillment === "pickup" && (
          <div className="text-orange-800">Cliente avisado: pronto para retirar no balcao.</div>
        )}
        {order.status === "cancelled" && (
          <div className="text-red-700">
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
            Avaliacao do cliente:{" "}
            <span className="text-amber-500" aria-label={`${order.rating} de 5 estrelas`}>
              {"★".repeat(order.rating)}
              <span className="text-ink-200">{"★".repeat(5 - order.rating)}</span>
            </span>
            {order.rating_comment ? <span className="italic"> — &ldquo;{order.rating_comment}&rdquo;</span> : null}
          </div>
        )}
      </dl>

      {order.status !== "completed" && order.status !== "cancelled" && (
        <p className="mt-3 rounded-xl bg-ink-50 px-3 py-2 text-sm font-semibold">
          {nextStepLabel(order, assignee?.display_name ?? assignee?.invited_email ?? null)}
        </p>
      )}
      {actions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {BUTTON_ACTIONS.filter((a) => actions.includes(a)).map((action) => (
            <form key={action} action={operateOrderAction}>
              <input type="hidden" name="order_id" value={order.id} />
              <input type="hidden" name="action" value={action} />
              <input type="hidden" name="back_to" value="/manager/orders" />
              <Button
                type="submit"
                variant={action === "decline_assignment" || action === "nudge" ? "secondary" : "primary"}
              >
                {action === "accept_assignment"
                  ? role === "courier"
                    ? "Aceitar e indo entregar"
                    : "Aceitar e indo levar"
                  : action === "complete" && order.fulfillment === "pickup"
                    ? "Entregue no balcao"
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
        <form action={reassignOrderAction} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="order_id" value={order.id} />
          <label className="kg-label">
            {neededRole === "waiter" ? "Garcom responsavel" : "Entregador responsavel"}
            <select
              name="member_id"
              defaultValue={order.assigned_member_id ?? ""}
              className="kg-input"
            >
              <option value="">Aguardando (sem responsavel)</option>
              {candidates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name ?? m.invited_email ?? "Equipe"} ({m.availability})
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="secondary">
            Reatribuir
          </Button>
        </form>
      )}
    </Card>
  );
}

/**
 * FOOD MANAGER - Pedidos (FOOD ORDER).
 * Lista do tenant da sessao (RLS), atualizacao por polling curto,
 * detalhe completo e avanco de status com historico/auditoria.
 */
export default async function ManagerOrdersPage({
  searchParams,
}: {
  searchParams: { status?: string; error?: string; saved?: string };
}) {
  const manager = await requireManager();
  const client = createSessionClient();
  const status = FILTERS.some((f) => f.value === searchParams.status)
    ? (searchParams.status as OrderStatus)
    : null;

  let orders: OrderWithItems[] = [];
  let loadError: string | null = null;
  try {
    orders = await listOrders(client, manager.tenantId, status);
  } catch {
    loadError =
      "Nao foi possivel carregar os pedidos. Se as migrations 0016/0019/0020 ainda nao foram aplicadas ao vivo, aplique-as no SQL Editor do Supabase.";
  }
  const members = await listTeamMembers(client, manager.tenantId).catch(() => [] as TeamMember[]);
  const canReassign = ["owner", "manager", "staff"].includes(manager.role);
  const newCount = orders.filter((o) => o.status === "received").length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="kg-title">Pedidos</h1>
          <p className="mt-1 text-sm text-ink-600">
            Delivery, retirada e mesa (QR ou escolhida). Cada funcao opera o que e dela: garcom aceita e leva mesa, entregador aceita e entrega delivery, cozinha prepara. Pedido novo apita em qualquer aba. Atualiza sozinho a cada 10 segundos.
            {newCount > 0 ? ` ${newCount} novo(s) aguardando aceite.` : ""}
          </p>
        </div>
        <OrdersAutoRefresh
          tenantId={manager.tenantId}
          orderIds={orders.map((o) => o.id)}
          newOrderIds={orders.filter((o) => o.status === "received").map((o) => o.id)}
        />
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Filtrar por status">
        {FILTERS.map((filter) => (
          <Link
            key={filter.label}
            href={filter.value ? `/manager/orders?status=${filter.value}` : "/manager/orders"}
            className={`kg-chip ${status === filter.value ? "border-ink-950 bg-ink-950 text-white" : "border-ink-200 bg-white text-ink-700"}`}
          >
            {filter.label}
          </Link>
        ))}
      </nav>

      {searchParams.saved === "1" && (
        <Card className="border-brand-200 bg-brand-50">
          <p className="text-sm text-brand-900">Pedido atualizado.</p>
        </Card>
      )}
      {searchParams.saved === "nudged" && (
        <Card className="border-brand-200 bg-brand-50">
          <p className="text-sm text-brand-900">Cozinha e atendimento avisados.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-200 bg-red-50">
          <p className="text-sm text-red-900">
            {searchParams.error === "transition"
              ? "Essa mudanca de status nao e permitida a partir do estado atual."
              : searchParams.error === "role"
                ? "Sua funcao nao pode fazer essa acao aqui. Use a sua tela de operacao."
                : "Nao foi possivel atualizar o pedido. Tente de novo."}
          </p>
        </Card>
      )}
      {loadError && (
        <Card className="border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">{loadError}</p>
        </Card>
      )}

      {orders.length === 0 && !loadError ? (
        <Card>
          <p className="text-sm text-ink-600">
            Nenhum pedido {status ? "neste status" : "ainda"}. Compartilhe o link do cardapio ou o QR Code das mesas
            para receber o primeiro.
          </p>
        </Card>
      ) : (
        orders.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            members={members}
            role={manager.role}
            memberId={manager.member.id}
            canReassign={canReassign}
          />
        ))
      )}
      <p className="text-xs text-ink-500">
        Tipos: {Object.values(FULFILLMENT_LABELS).join(" · ")}. Pagamento e registrado, cobrado direto com o cliente.
      </p>
    </div>
  );
}
