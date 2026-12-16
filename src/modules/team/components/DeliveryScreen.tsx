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
import { openOrdersSignature } from "@/modules/orders/polling";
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
import { IdentityHeader, pageIdentityClass } from "@/components/ui/page-identity";

const AVAILABILITY_STYLES: Record<MemberAvailability, string> = {
  available: "bg-brand-600 text-white border-brand-600",
  busy: "bg-amber-800 text-white border-amber-800",
  offline: "bg-ink-800 text-white border-ink-800",
};

function destination(order: OrderWithItems): string {
  if (order.fulfillment === "table") {
    return `MESA ${order.table_number ?? "?"}${order.table_selection === "manual" ? " (escolhida pelo cliente — conferir)" : ""}`;
  }
  if (order.fulfillment === "delivery") return `DELIVERY — ${order.delivery_address ?? "endereço não informado"}`;
  return "RETIRADA NO BALCÃO";
}

/**
 * Destino em destaque conforme a função: garçom lê a mesa de relance;
 * entregador lê o endereço como rota (rótulo + endereço grande +
 * referência em caixa própria).
 */
function DestinationBlock({ order, isWaiter }: { order: OrderWithItems; isWaiter: boolean }) {
  if (!isWaiter && order.fulfillment === "delivery") {
    return (
      <div className="min-w-0 rounded-2xl border border-ink-200 border-l-4 border-l-ink-900 bg-cream-100 px-4 py-3">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-ink-600">Endereço de entrega</p>
        <p className="mt-1 break-words text-2xl font-extrabold leading-snug tracking-tight text-ink-950 sm:text-3xl">
          {order.delivery_address ?? "Endereço não informado"}
        </p>
        {order.address_reference && (
          <p className="mt-1.5 break-words text-base font-semibold text-ink-900">Referência: {order.address_reference}</p>
        )}
      </div>
    );
  }
  return (
    <p className="break-words text-3xl font-extrabold leading-tight tracking-tight text-ink-950 sm:text-4xl">{destination(order)}</p>
  );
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
  const title = isWaiter ? "Garçom" : "Entregas";
  const identity = isWaiter ? "action" : "route";
  const accentRing = "border-ink-900 ring-ink-200";
  const fulfillment = isWaiter ? "table" : "delivery";
  let orders: OrderWithItems[] = [];
  let loadError: string | null = null;
  try {
    orders = await listOrders(client, manager.tenantId);
  } catch {
    loadError = "Não foi possível carregar os pedidos. Se a migration 0020 ainda não foi aplicada, aplique-a no SQL Editor.";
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
    <div className={`${pageIdentityClass(identity)} flex flex-col gap-5`}>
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
      <IdentityHeader
        identity={identity}
        title={title}
        subtitle={
          isWaiter
            ? "Fila completa das mesas: aceite o pedido novo, acompanhe o preparo e leve quando ficar pronto. Pedido novo apita em qualquer aba do Manager. Atualiza sozinho; com a aba fechada não há aviso."
            : "Fila completa do delivery: aceite o pedido novo, acompanhe o preparo, retire no balcão e entregue. Pedido novo apita em qualquer aba do Manager. Atualiza sozinho; com a aba fechada não há aviso."
        }
      >
        <div className="flex w-full min-w-0 max-w-sm flex-col items-stretch gap-2">
          <p
            className={`break-words rounded-full px-4 py-2.5 text-center text-base font-extrabold text-white ${
              availability === "available" ? "bg-brand-600" : availability === "busy" ? "bg-amber-800" : "bg-ink-800"
            }`}
            role="status"
          >
            {AVAILABILITY_LABELS[availability]}
            {mine.length > 0 ? ` · ${mine.length} entrega(s) com você` : ""}
          </p>
          <div className="min-w-0 rounded-2xl border border-ink-200 bg-cream-100 px-3 py-2">
            <OperationAutoRefresh
              tenantId={manager.tenantId}
              watchIds={mine.map((o) => o.id)}
              label={isWaiter ? "Novo pedido para você levar à mesa!" : "Nova entrega para você!"}
              initialSignature={openOrdersSignature(orders, Date.now())}
            />
          </div>
        </div>
      </IdentityHeader>

      <Card className="border-l-4 border-l-ink-900">
        <p className="text-base font-bold text-ink-950">
          Minha disponibilidade: {AVAILABILITY_LABELS[availability]}
          {availability === "busy" ? " — o sistema não atribui outro pedido para você agora." : ""}
          {availability === "offline" ? " — você não recebe pedidos automáticos." : ""}
        </p>
        <div className="mt-3 flex flex-wrap gap-2.5" role="group" aria-label="Minha disponibilidade">
          {(Object.keys(AVAILABILITY_LABELS) as MemberAvailability[]).map((value) => (
            <form key={value} action={setAvailabilityAction} className="min-w-32 flex-1">
              <input type="hidden" name="availability" value={value} />
              <button
                type="submit"
                aria-pressed={availability === value}
                className={`min-h-14 w-full rounded-2xl border px-4 py-3 text-base font-extrabold transition-transform active:scale-[0.98] ${
                  availability === value ? AVAILABILITY_STYLES[value] : "border-ink-300 bg-white text-ink-900 hover:bg-cream-100"
                }`}
              >
                {AVAILABILITY_LABELS[value]}
              </button>
            </form>
          ))}
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-600">
          Ao tocar &ldquo;{isWaiter ? "Indo levar" : "Indo entregar"}&rdquo; você fica ocupado automaticamente;
          ao concluir a entrega, volta a disponível. Pedido atribuído abre alerta em tela cheia com
          som e vibração até aceitar ou recusar.
        </p>
        <div className="mt-3">
          <ShiftScreenLock />
        </div>
      </Card>

      {searchParams.saved === "1" && <div className="kg-alert-ok" role="status">Atualizado.</div>}
      {searchParams.saved === "nudged" && (
        <div className="kg-alert-ok" role="status">Cozinha e atendimento avisados. Aguarde o pedido ficar pronto.</div>
      )}
      {searchParams.error && (
        <div className="kg-alert-error" role="alert">
          {searchParams.error === "transition"
            ? "Esse pedido mudou de estado ou não está mais com você. A lista já foi atualizada."
            : searchParams.error === "role"
              ? isWaiter
                ? "Garçom só opera pedidos de mesa. Delivery e retirada são de outra função."
                : "Entregador só opera pedidos delivery. Mesa e retirada são de outra função."
              : "Não foi possível atualizar. Tente de novo."}
        </div>
      )}
      {loadError && <div className="kg-alert-warn" role="alert">{loadError}</div>}


      {(queueNew.length > 0 || queuePreparing.length > 0) && (
        <section aria-label={isWaiter ? "Fila das mesas" : "Fila do delivery"}>
          <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-ink-950">
            {isWaiter ? "Fila das mesas" : "Fila do delivery"}
            <span className="rounded-full bg-ink-900 px-2.5 py-0.5 text-sm font-extrabold tabular-nums text-white">
              {queueNew.length + queuePreparing.length}
            </span>
          </h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {[...queueNew, ...queuePreparing].map((order) => {
              const actions = allowedOrderActions(manager.role, order, manager.member.id);
              return (
                <Card key={order.id} className={order.status === "received" ? `ring-2 ${accentRing}` : ""}>
                  <DestinationBlock order={order} isWaiter={isWaiter} />
                  <p className="mt-1.5 break-words text-sm leading-relaxed text-ink-600">
                    {order.short_code ?? "Pedido"} ·{" "}
                    <span className={`kg-badge ${order.status === "received" ? "bg-red-700 text-white" : order.status === "accepted" ? "bg-ink-100 text-ink-900" : "bg-amber-100 text-amber-900"}`}>
                      {order.status === "received" ? "novo" : order.status === "accepted" ? "aceito" : "preparando"}
                    </span>{" "}
                    · {formatDateTime(order.created_at)} · <strong className="tabular-nums text-ink-900">{formatBRL(order.total_cents)}</strong>
                  </p>
                  <ul className="mt-3 flex flex-col gap-1.5 border-t border-ink-200 pt-3 text-base text-ink-900">
                    {order.items.map((item) => (
                      <li key={item.id}>
                        <span className="font-semibold">{item.quantity}x {item.product_name ?? "Item"}</span>
                        {item.addons.map((a) => (
                          <span key={a.id} className="block break-words pl-4 text-sm text-ink-600">+ {a.addon_name ?? "Adicional"}</span>
                        ))}
                        {item.note && <span className="block break-words pl-4 text-sm font-semibold italic text-amber-900">Obs.: {item.note}</span>}
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-3 space-y-1.5 break-words border-t border-ink-200 pt-3 text-base leading-relaxed text-ink-800">
                    {order.customer_name && (
                      <div>Cliente: <strong>{order.customer_name}</strong>{order.customer_contact ? ` · ${order.customer_contact}` : ""}</div>
                    )}
                    <div>Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong></div>
                    {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
                  </dl>
                  <p className="mt-3 break-words rounded-xl border border-ink-200 bg-cream-100 px-3 py-2.5 text-base font-bold text-ink-950">{nextStepLabel(order)}</p>
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    {actions.includes("accept") && (
                      <form action={operateOrderAction} className="min-w-48 flex-1">
                        <input type="hidden" name="order_id" value={order.id} />
                        <input type="hidden" name="action" value="accept" />
                        <input type="hidden" name="back_to" value={isWaiter ? "/manager/waiter" : "/manager/courier"} />
                        <Button type="submit" className="min-h-14 w-full px-6 py-3.5 text-lg">
                          {isWaiter ? "Aceitar pedido da mesa" : "Aceitar delivery"}
                        </Button>
                      </form>
                    )}
                    {actions.includes("nudge") && (
                      <form action={operateOrderAction} className="min-w-48 flex-1">
                        <input type="hidden" name="order_id" value={order.id} />
                        <input type="hidden" name="action" value="nudge" />
                        <input type="hidden" name="back_to" value={isWaiter ? "/manager/waiter" : "/manager/courier"} />
                        <Button type="submit" variant="secondary" className="min-h-14 w-full px-6 py-3.5 text-lg">
                          Chamar atenção da cozinha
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
        <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-ink-950">
          Minhas entregas
          <span className="rounded-full bg-ink-900 px-2.5 py-0.5 text-sm font-extrabold tabular-nums text-white">
            {mine.length}
          </span>
        </h2>
        {mine.length === 0 && !loadError ? (
          <div className="kg-empty mt-3 text-base">
            <p className="font-bold text-ink-800">Nenhum pedido atribuído a você agora.</p>
            <p className="mt-1">
              {availability !== "available"
                ? "Fique Disponível para receber automaticamente quando um pedido ficar pronto."
                : "Quando um pedido ficar pronto, ele aparece aqui e apita."}
            </p>
          </div>
        ) : (
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {mine.map((order) => (
              <Card key={order.id} className={`ring-2 ${accentRing}`}>
                <DestinationBlock order={order} isWaiter={isWaiter} />
                <p className="mt-1.5 break-words text-sm leading-relaxed text-ink-600">
                  {order.short_code ?? "Pedido"} · <span className="kg-badge bg-brand-600 text-white">pronto</span> ·{" "}
                  {formatDateTime(order.created_at)} · <strong className="tabular-nums text-ink-900">{formatBRL(order.total_cents)}</strong>
                </p>
                <ul className="mt-3 flex flex-col gap-1.5 border-t border-ink-200 pt-3 text-base text-ink-900">
                  {order.items.map((item) => (
                    <li key={item.id}>
                      <span className="font-semibold">
                        {item.quantity}x {item.product_name ?? "Item"}
                      </span>
                      {item.addons.map((a) => (
                        <span key={a.id} className="block break-words pl-4 text-sm text-ink-600">
                          + {a.addon_name ?? "Adicional"}
                        </span>
                      ))}
                      {item.note && <span className="block break-words pl-4 text-sm font-semibold italic text-amber-900">Obs.: {item.note}</span>}
                    </li>
                  ))}
                </ul>
                <dl className="mt-3 space-y-1.5 break-words border-t border-ink-200 pt-3 text-base leading-relaxed text-ink-800">
                  {order.customer_name && (
                    <div>
                      Cliente: <strong>{order.customer_name}</strong>
                      {order.customer_contact ? ` · ${order.customer_contact}` : ""}
                    </div>
                  )}
                  <div>
                    Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong>
                  </div>
                  {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
                </dl>
                <div className="mt-4 flex flex-wrap items-stretch gap-2.5">
                  {!order.delivery_started_at ? (
                    <form action={startDeliveryAction} className="min-w-40 flex-1">
                      <input type="hidden" name="order_id" value={order.id} />
                      <Button type="submit" className="min-h-16 w-full px-6 py-4 text-xl">
                        {isWaiter ? "Indo levar" : "Indo entregar"}
                      </Button>
                    </form>
                  ) : (
                    <p className="flex min-h-16 flex-1 items-center justify-center rounded-2xl border border-amber-300 bg-amber-100 px-4 py-3 text-center text-lg font-extrabold text-amber-900">
                      {isWaiter ? "Levando para a mesa…" : "Saiu para entrega…"}
                    </p>
                  )}
                  <form action={completeDeliveryAction} className="min-w-40 flex-1">
                    <input type="hidden" name="order_id" value={order.id} />
                    <Button type="submit" variant={order.delivery_started_at ? "primary" : "secondary"} className="min-h-16 w-full px-6 py-4 text-xl">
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
        <section aria-label="Aguardando responsável">
          <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-ink-950">
            Aguardando {isWaiter ? "garçom" : "entregador"}
            <span className="rounded-full bg-amber-800 px-2.5 py-0.5 text-sm font-extrabold tabular-nums text-white">
              {waiting.length}
            </span>
          </h2>
          <p className="mt-1.5 break-words text-sm leading-relaxed text-ink-600">
            {canTakeMore
              ? maxSimultaneous === 2 && mine.length === 1
                ? "Você pode pegar um segundo pedido para levar junto."
                : "Você pode pegar um destes pedidos."
              : maxSimultaneous === 1
                ? "Você já está com uma entrega. O dono pode permitir 2 simultâneas em Configurações > Operação."
                : "Você já está no limite de entregas simultâneas."}
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {waiting.map((order) => (
              <Card key={order.id} className="border-2 border-amber-700">
                <DestinationBlock order={order} isWaiter={isWaiter} />
                <p className="mt-1.5 break-words text-sm leading-relaxed text-ink-600">
                  {order.short_code ?? "Pedido"} · {order.items.map((i) => `${i.quantity}x ${i.product_name ?? "Item"}`).join(", ")}
                </p>
                {canTakeMore && (
                  <form action={takeReadyOrderAction} className="mt-3">
                    <input type="hidden" name="order_id" value={order.id} />
                    <Button type="submit" className="min-h-14 w-full px-6 py-3.5 text-lg">Pegar este pedido</Button>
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
