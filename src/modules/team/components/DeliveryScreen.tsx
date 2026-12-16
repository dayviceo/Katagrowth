/**
 * EQUIPE E OPERACAO - tela do garcom e do entregador (mesma mecanica):
 * disponibilidade com um toque, entregas atribuidas a mim, "indo
 * levar/entregar" (ocupado, sistema nao apita outro), "entregue"
 * (conclui e volta a disponivel) e pegar um pronto sem dono quando a
 * configuracao permite segundo simultaneo.
 */
import { formatBRL, formatDateTime } from "@/lib/format";
import type { ManagerSession } from "@/lib/auth/manager";
import { createSessionClient } from "@/lib/supabase/server";
import { listOrders } from "@/modules/orders/service";
import { PAYMENT_LABELS, type OrderWithItems } from "@/modules/orders/types";
import { expireAssignments, getOperationSettings } from "@/modules/team/service";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { AssignmentAlert, ShiftScreenLock } from "@/modules/team/components/AssignmentAlert";
import { AVAILABILITY_LABELS, type MemberAvailability } from "@/modules/team/types";
import { OperationAutoRefresh } from "@/modules/team/components/OperationAutoRefresh";
import { operateOrderAction } from "@/app/(manager)/manager/orders/actions";
import {
  allowedOrderActions,
  nextStepLabel,
} from "@/modules/orders/operation";
import {
  completeDeliveryAction,
  declineAssignmentAction,
  setAvailabilityAction,
  startDeliveryAction,
  takeReadyOrderAction,
} from "@/app/(manager)/manager/waiter/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const AVAILABILITY_STYLES: Record<MemberAvailability, string> = {
  available: "bg-green-600 text-white border-green-600",
  busy: "bg-amber-500 text-white border-amber-500",
  offline: "bg-neutral-700 text-white border-neutral-700",
};

function destination(order: OrderWithItems): string {
  if (order.fulfillment === "table") {
    return `MESA ${order.table_number ?? "?"}${order.table_selection === "manual" ? " (escolhida pelo cliente — conferir)" : ""}`;
  }
  if (order.fulfillment === "delivery") return `DELIVERY — ${order.delivery_address ?? "endereco nao informado"}`;
  return "RETIRADA NO BALCAO";
}

export async function DeliveryScreen({
  manager,
  kind,
  searchParams,
}: {
  manager: ManagerSession;
  kind: "waiter" | "courier";
  searchParams: { error?: string; saved?: string };
}) {
  const client = createSessionClient();
  // Atribuicao aguardando aceite alem do limite volta para a fila.
  try {
    await expireAssignments(createServiceRoleClient(), manager.tenantId, manager.user.id);
  } catch {
    /* sem 0021/servico: lista segue como esta */
  }
  const isWaiter = kind === "waiter";
  const title = isWaiter ? "Garcom" : "Entregas";
  const fulfillment = isWaiter ? "table" : "delivery";
  let orders: OrderWithItems[] = [];
  let loadError: string | null = null;
  try {
    orders = await listOrders(client, manager.tenantId);
  } catch {
    loadError = "Nao foi possivel carregar os pedidos. Se a migration 0020 ainda nao foi aplicada, aplique-a no SQL Editor.";
  }
  const settings = await getOperationSettings(client, manager.tenantId).catch(() => null);
  const maxSimultaneous = settings?.maxSimultaneous ?? 1;
  const mine2 = orders.filter((o) => o.fulfillment === fulfillment);
  const queueNew = mine2.filter((o) => o.status === "received");
  const queuePreparing = mine2.filter((o) => o.status === "accepted" || o.status === "preparing");
  const ready = orders.filter((o) => o.status === "ready" && o.fulfillment === fulfillment);
  const mine = ready.filter((o) => o.assigned_member_id === manager.member.id);
  const waiting = ready.filter((o) => !o.assigned_member_id);
  const canTakeMore = mine.length < maxSimultaneous;
  const availability = manager.teamMember.availability;
  const alertOrder = mine.find(
    (o) => o.assignment_state === "awaiting_accept" && !o.delivery_started_at,
  );

  return (
    <div className="flex flex-col gap-5">
      {alertOrder && (
        <AssignmentAlert
          order={{
            id: alertOrder.id,
            destination: destination(alertOrder),
            summary: `${alertOrder.short_code ?? "Pedido"} · ${alertOrder.items
              .map((i) => `${i.quantity}x ${i.product_name ?? "Item"}`)
              .join(", ")} · ${formatBRL(alertOrder.total_cents)}`,
            deadlineAt: alertOrder.assignment_deadline_at,
          }}
          acceptLabel={isWaiter ? "Aceitar e indo levar" : "Aceitar e indo entregar"}
          acceptAction={startDeliveryAction}
          declineAction={declineAssignmentAction}
        />
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-neutral-600">
            {isWaiter
              ? "Fila completa das mesas: aceite o pedido novo, acompanhe o preparo e leve quando ficar pronto."
              : "Fila completa do delivery: aceite o pedido novo, acompanhe o preparo, retire no balcao e entregue."}{" "}
            Pedido novo apita em qualquer aba do Manager. Atualiza sozinho; com a aba fechada nao ha aviso.
          </p>
        </div>
        <OperationAutoRefresh
          tenantId={manager.tenantId}
          watchIds={mine.map((o) => o.id)}
          label={isWaiter ? "Novo pedido para voce levar a mesa!" : "Nova entrega para voce!"}
        />
      </div>

      <Card>
        <p className="text-sm font-semibold">
          Minha disponibilidade: {AVAILABILITY_LABELS[availability]}
          {availability === "busy" ? " — o sistema nao atribui outro pedido para voce agora." : ""}
          {availability === "offline" ? " — voce nao recebe pedidos automaticos." : ""}
        </p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Minha disponibilidade">
          {(Object.keys(AVAILABILITY_LABELS) as MemberAvailability[]).map((value) => (
            <form key={value} action={setAvailabilityAction}>
              <input type="hidden" name="availability" value={value} />
              <button
                type="submit"
                aria-pressed={availability === value}
                className={`rounded-full border px-4 py-2.5 text-sm font-semibold ${
                  availability === value ? AVAILABILITY_STYLES[value] : "border-neutral-300 bg-white"
                }`}
              >
                {AVAILABILITY_LABELS[value]}
              </button>
            </form>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          Ao clicar &ldquo;{isWaiter ? "Indo levar" : "Indo entregar"}&rdquo; voce fica ocupado automaticamente;
          ao concluir a entrega, volta a disponivel. Pedido atribuido abre alerta em tela cheia com
          som e vibracao ate aceitar ou recusar.
        </p>
        <div className="mt-3">
          <ShiftScreenLock />
        </div>
      </Card>

      {searchParams.saved === "1" && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Atualizado.</p>
        </Card>
      )}
      {searchParams.saved === "nudged" && (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-900">Cozinha e atendimento avisados. Aguarde o pedido ficar pronto.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="border-red-300 bg-red-50">
          <p className="text-sm text-red-900">
            {searchParams.error === "transition"
              ? "Esse pedido mudou de estado ou nao esta mais com voce. A lista ja foi atualizada."
              : searchParams.error === "role"
                ? isWaiter
                  ? "Garcom so opera pedidos de mesa. Delivery e retirada sao de outra funcao."
                  : "Entregador so opera pedidos delivery. Mesa e retirada sao de outra funcao."
                : "Nao foi possivel atualizar. Tente de novo."}
          </p>
        </Card>
      )}
      {loadError && (
        <Card className="border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">{loadError}</p>
        </Card>
      )}


      {(queueNew.length > 0 || queuePreparing.length > 0) && (
        <section aria-label={isWaiter ? "Fila das mesas" : "Fila do delivery"}>
          <h2 className="text-lg font-bold">
            {isWaiter ? "Fila das mesas" : "Fila do delivery"} ({queueNew.length + queuePreparing.length})
          </h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {[...queueNew, ...queuePreparing].map((order) => {
              const actions = allowedOrderActions(manager.role, order, manager.member.id);
              return (
                <Card key={order.id} className={order.status === "received" ? "border-green-500 ring-2 ring-green-200" : ""}>
                  <p className="text-xl font-bold">{destination(order)}</p>
                  <p className="mt-1 text-sm text-neutral-600">
                    {order.short_code ?? "Pedido"} · {order.status === "received" ? "novo" : order.status === "accepted" ? "aceito" : "preparando"} · {formatDateTime(order.created_at)} · {formatBRL(order.total_cents)}
                  </p>
                  <ul className="mt-3 flex flex-col gap-1 border-t border-neutral-100 pt-3 text-sm">
                    {order.items.map((item) => (
                      <li key={item.id}>
                        <span className="font-semibold">{item.quantity}x {item.product_name ?? "Item"}</span>
                        {item.addons.map((a) => (
                          <span key={a.id} className="block pl-4 text-xs text-neutral-600">+ {a.addon_name ?? "Adicional"}</span>
                        ))}
                        {item.note && <span className="block pl-4 text-xs italic text-amber-800">Obs.: {item.note}</span>}
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-3 space-y-1 border-t border-neutral-100 pt-3 text-sm text-neutral-700">
                    {order.customer_name && (
                      <div>Cliente: <strong>{order.customer_name}</strong>{order.customer_contact ? ` · ${order.customer_contact}` : ""}</div>
                    )}
                    {!isWaiter && order.address_reference && <div>Referencia: {order.address_reference}</div>}
                    <div>Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong></div>
                    {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
                  </dl>
                  <p className="mt-3 rounded-xl bg-neutral-100 px-3 py-2 text-sm font-semibold">{nextStepLabel(order)}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {actions.includes("accept") && (
                      <form action={operateOrderAction}>
                        <input type="hidden" name="order_id" value={order.id} />
                        <input type="hidden" name="action" value="accept" />
                        <input type="hidden" name="back_to" value={isWaiter ? "/manager/waiter" : "/manager/courier"} />
                        <Button type="submit" className="px-5 py-3 text-base">
                          {isWaiter ? "Aceitar pedido da mesa" : "Aceitar delivery"}
                        </Button>
                      </form>
                    )}
                    {actions.includes("nudge") && (
                      <form action={operateOrderAction}>
                        <input type="hidden" name="order_id" value={order.id} />
                        <input type="hidden" name="action" value="nudge" />
                        <input type="hidden" name="back_to" value={isWaiter ? "/manager/waiter" : "/manager/courier"} />
                        <Button type="submit" variant="secondary" className="px-5 py-3 text-base">
                          Chamar atencao da cozinha
                        </Button>
                      </form>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <section aria-label="Minhas entregas">
        <h2 className="text-lg font-bold">Minhas entregas ({mine.length})</h2>
        {mine.length === 0 && !loadError ? (
          <Card className="mt-3">
            <p className="text-sm text-neutral-600">
              Nenhum pedido atribuido a voce agora.{" "}
              {availability !== "available"
                ? "Fique Disponivel para receber automaticamente quando um pedido ficar pronto."
                : "Quando um pedido ficar pronto, ele aparece aqui e apita."}
            </p>
          </Card>
        ) : (
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {mine.map((order) => (
              <Card key={order.id} className="border-green-500 ring-2 ring-green-200">
                <p className="text-xl font-bold">{destination(order)}</p>
                <p className="mt-1 text-sm text-neutral-600">
                  {order.short_code ?? "Pedido"} · pronto · {formatDateTime(order.created_at)} · {formatBRL(order.total_cents)}
                </p>
                <ul className="mt-3 flex flex-col gap-1 border-t border-neutral-100 pt-3 text-sm">
                  {order.items.map((item) => (
                    <li key={item.id}>
                      <span className="font-semibold">
                        {item.quantity}x {item.product_name ?? "Item"}
                      </span>
                      {item.addons.map((a) => (
                        <span key={a.id} className="block pl-4 text-xs text-neutral-600">
                          + {a.addon_name ?? "Adicional"}
                        </span>
                      ))}
                      {item.note && <span className="block pl-4 text-xs italic text-amber-800">Obs.: {item.note}</span>}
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
                  {order.fulfillment === "delivery" && order.address_reference && (
                    <div>Referencia: {order.address_reference}</div>
                  )}
                  <div>
                    Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong>
                  </div>
                  {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  {!order.delivery_started_at ? (
                    <form action={startDeliveryAction}>
                      <input type="hidden" name="order_id" value={order.id} />
                      <Button type="submit" className="px-5 py-3 text-base">
                        {isWaiter ? "Indo levar" : "Indo entregar"}
                      </Button>
                    </form>
                  ) : (
                    <p className="rounded-full bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">
                      {isWaiter ? "Levando para a mesa..." : "Saiu para entrega..."}
                    </p>
                  )}
                  <form action={completeDeliveryAction}>
                    <input type="hidden" name="order_id" value={order.id} />
                    <Button type="submit" variant={order.delivery_started_at ? "primary" : "secondary"} className="px-5 py-3 text-base">
                      Entregue
                    </Button>
                  </form>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {waiting.length > 0 && (
        <section aria-label="Aguardando responsavel">
          <h2 className="text-lg font-bold">
            Aguardando {isWaiter ? "garcom" : "entregador"} ({waiting.length})
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            {canTakeMore
              ? maxSimultaneous === 2 && mine.length === 1
                ? "Voce pode pegar um segundo pedido para levar junto."
                : "Voce pode pegar um destes pedidos."
              : maxSimultaneous === 1
                ? "Voce ja esta com uma entrega. O dono pode permitir 2 simultaneas em Configuracoes > Operacao."
                : "Voce ja esta no limite de entregas simultaneas."}
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {waiting.map((order) => (
              <Card key={order.id} className="border-amber-400">
                <p className="text-lg font-bold">{destination(order)}</p>
                <p className="mt-1 text-sm text-neutral-600">
                  {order.short_code ?? "Pedido"} · {order.items.map((i) => `${i.quantity}x ${i.product_name ?? "Item"}`).join(", ")}
                </p>
                {canTakeMore && (
                  <form action={takeReadyOrderAction} className="mt-3">
                    <input type="hidden" name="order_id" value={order.id} />
                    <Button type="submit">Pegar este pedido</Button>
                  </form>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
