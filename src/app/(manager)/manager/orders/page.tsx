// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { requireManager } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/format";
import { NEXT_ORDER_STATUS } from "@/modules/orders/pricing";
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
import { reassignOrderAction, updateOrderStatusAction } from "@/app/(manager)/manager/orders/actions";
import { canAdvanceKitchen, canCancelOrders } from "@/lib/auth/roles";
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

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  received: "Aceitar pedido",
  accepted: "Comecar preparo",
  preparing: "Marcar pronto",
  ready: "Concluir / entregar",
};

function OrderCard({
  order,
  members,
  canAdvance,
  canCancel,
  canReassign,
}: {
  order: OrderWithItems;
  members: TeamMember[];
  canAdvance: boolean;
  canCancel: boolean;
  canReassign: boolean;
}) {
  const assignee = order.assigned_member_id
    ? members.find((m) => m.id === order.assigned_member_id)
    : null;
  const neededRole = deliveryRoleFor(order.fulfillment);
  const candidates = neededRole
    ? members.filter((m) => m.role === neededRole && m.status === "active")
    : [];
  const next = NEXT_ORDER_STATUS[order.status];
  const isNew = order.status === "received";
  return (
    <Card className={isNew ? "border-green-500 ring-2 ring-green-200" : ""}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold">
            {order.short_code ?? "Pedido"}{" "}
            <span
              className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${isNew ? "bg-green-600 text-white" : "bg-neutral-100 text-neutral-700"}`}
            >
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
          <p className="text-xs text-neutral-500">{formatDateTime(order.created_at)}</p>
        </div>
        <p className="text-lg font-bold">{formatBRL(order.total_cents)}</p>
      </div>

      <ul className="mt-3 flex flex-col gap-2 border-t border-neutral-100 pt-3 text-sm">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-semibold">
              {item.quantity}x {item.product_name ?? "Item"}
            </span>{" "}
            <span className="text-neutral-600">
              ({formatBRL((item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity)})
            </span>
            {item.addons.map((a) => (
              <p key={a.id} className="pl-4 text-xs text-neutral-600">
                + {a.addon_name ?? "Adicional"}
                {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
              </p>
            ))}
            {item.note && <p className="pl-4 text-xs font-medium italic text-amber-800">Obs.: {item.note}</p>}
          </li>
        ))}
      </ul>

      <dl className="mt-3 space-y-1 border-t border-neutral-100 pt-3 text-sm text-neutral-700">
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
              <span className="text-neutral-300">{"★".repeat(5 - order.rating)}</span>
            </span>
            {order.rating_comment ? <span className="italic"> — &ldquo;{order.rating_comment}&rdquo;</span> : null}
          </div>
        )}
      </dl>

      {order.status !== "completed" && order.status !== "cancelled" && (canAdvance || canCancel) && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {next && canAdvance && (
            <form action={updateOrderStatusAction}>
              <input type="hidden" name="order_id" value={order.id} />
              <input type="hidden" name="to_status" value={next} />
              <Button type="submit">{NEXT_LABEL[order.status]}</Button>
            </form>
          )}
          {canCancel && <ManagerCancelOrder orderId={order.id} shortCode={order.short_code} />}
        </div>
      )}
      {order.status === "ready" && neededRole && canReassign && !order.delivery_started_at && (
        <form action={reassignOrderAction} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="order_id" value={order.id} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            {neededRole === "waiter" ? "Garcom responsavel" : "Entregador responsavel"}
            <select
              name="member_id"
              defaultValue={order.assigned_member_id ?? ""}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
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
  const canAdvance = canAdvanceKitchen(manager.role);
  const canCancel = canCancelOrders(manager.role);
  const canReassign = canCancel;
  const newCount = orders.filter((o) => o.status === "received").length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Pedidos</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Delivery, retirada e mesa (QR ou escolhida). Pronto chama garcom/entregador disponivel. Atualiza sozinho a cada 10 segundos.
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
            className={`rounded-full border px-3 py-1.5 text-sm font-medium ${status === filter.value ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"}`}
          >
            {filter.label}
          </Link>
        ))}
      </nav>

      {searchParams.saved === "1" && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Pedido atualizado.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-300 bg-red-50">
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
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">{loadError}</p>
        </Card>
      )}

      {orders.length === 0 && !loadError ? (
        <Card>
          <p className="text-sm text-neutral-600">
            Nenhum pedido {status ? "neste status" : "ainda"}. Compartilhe o link do cardapio ou o QR Code das mesas
            para receber o primeiro.
          </p>
        </Card>
      ) : (
        orders.map((order) => (
          <OrderCard key={order.id} order={order} members={members} canAdvance={canAdvance} canCancel={canCancel} canReassign={canReassign} />
        ))
      )}
      <p className="text-xs text-neutral-500">
        Tipos: {Object.values(FULFILLMENT_LABELS).join(" · ")}. Pagamento e registrado, cobrado direto com o cliente.
      </p>
    </div>
  );
}
