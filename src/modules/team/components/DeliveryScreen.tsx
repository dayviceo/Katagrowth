/**
 * EQUIPE E OPERACAO - tela do garçom e do entregador (mesma mecanica):
 * disponibilidade com um toque, entregas atribuidas a mim, "indo
 * levar/entregar" (ocupado, sistema não apita outro), "entregue"
 * (conclui e volta a disponível) e pegar um pronto sem dono quando a
 * configuração permite segundo simultaneo.
 */
import { formatBRL, formatDateTime } from "@/lib/format";
import { navigationLinks } from "@/modules/delivery/geo";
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
import {
  EMPTY_ORDER_VISUALS,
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

const AVAILABILITY_STYLES: Record<MemberAvailability, string> = {
  available: "kg-status-ready border-[var(--kg-status-ready-dot)]",
  busy: "kg-status-prep border-[var(--kg-status-prep-dot)]",
  offline: "kg-active",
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
      <div className="min-w-0 rounded-2xl border border-[var(--kg-border)] border-l-4 border-l-[var(--kg-text)] bg-[var(--kg-surface-2)] px-4 py-3.5 shadow-[var(--kg-shadow)]">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--kg-muted)]">Endereço de entrega</p>
        <p className="mt-1 break-words text-xl font-extrabold leading-snug tracking-tight text-[var(--kg-text)] sm:text-3xl">
          {order.delivery_address ?? "Endereço não informado"}
        </p>
        {order.address_reference && (
          <p className="mt-1.5 break-words text-base font-semibold text-[var(--kg-text)]">Referência: {order.address_reference}</p>
        )}
        {order.delivery_zone_name && (
          <p className="mt-1.5 text-base font-semibold text-[var(--kg-text)]">
            Zona: {order.delivery_zone_name}
            {order.delivery_eta_minutes ? ` · tempo estimado ${order.delivery_eta_minutes} min` : ""}
          </p>
        )}
        {(() => {
          const links = navigationLinks(
            order.delivery_address,
            order.delivery_latitude !== null && order.delivery_longitude !== null
              ? { latitude: order.delivery_latitude, longitude: order.delivery_longitude }
              : null,
          );
          return links ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={links.googleMaps} target="_blank" rel="noreferrer" className="flex min-h-14 flex-1 items-center justify-center rounded-2xl bg-[var(--kg-active-bg)] px-4 py-3 text-base font-extrabold text-[var(--kg-active-fg)] shadow-[var(--kg-shadow)] transition-transform active:scale-[0.98]">
                Navegar no Google Maps
              </a>
              <a href={links.waze} target="_blank" rel="noreferrer" className="flex min-h-14 flex-1 items-center justify-center rounded-2xl border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-4 py-3 text-base font-extrabold text-[var(--kg-text)] shadow-[var(--kg-shadow)] transition-transform active:scale-[0.98]">
                Navegar no Waze
              </a>
            </div>
          ) : null;
        })()}
      </div>
    );
  }
  return (
    <p className="break-words text-2xl font-extrabold leading-tight tracking-tight text-[var(--kg-text)] sm:text-4xl">{destination(order)}</p>
  );
}

interface NormalizedPlace {
  photoUrl: string | null;
  title: string;
  subtitle: string;
  /** "Área · Mesa N" quando a área é conhecida; senão null. */
  label: string | null;
}

/**
 * Local da mesa a partir do PlaceVisual da base visual: foto real da
 * mesa (senão da área; sem nenhuma, null — placeholder digno é do
 * PlacePhoto), com área e mesa em destaque junto ao destino.
 */
function normalizedPlace(order: OrderWithItems, visuals: OrderVisuals): NormalizedPlace {
  const place = placeVisualForOrder(order, visuals);
  const mesa = `Mesa ${order.table_number ?? "?"}`;
  const area = place?.areaName ?? null;
  const tableLabel = place?.tableLabel ?? null;
  const title = area ?? tableLabel ?? mesa;
  const subtitle =
    area && tableLabel ? `${tableLabel} · ${mesa}` : title === mesa ? "Local da mesa" : mesa;
  return {
    photoUrl: place?.photoUrl ?? null,
    title,
    subtitle,
    label: area ? `${area} · ${mesa}` : null,
  };
}

/**
 * Foto da mesa/área DIRETO no card do garçom (toque amplia, via
 * PlacePhoto), com área+mesa em destaque logo abaixo do destino.
 * Entregador (delivery) não tem foto de local: endereço segue o
 * destaque no DestinationBlock.
 */
function WaiterPlacePhoto({ order, visuals }: { order: OrderWithItems; visuals: OrderVisuals }) {
  if (order.fulfillment !== "table") return null;
  const place = normalizedPlace(order, visuals);
  return (
    <div className="mt-3 min-w-0">
      {place.label && (
        <p className="mb-2 break-words text-lg font-extrabold leading-snug tracking-tight text-[var(--kg-text)]">
          {place.label}
        </p>
      )}
      <PlacePhoto photoUrl={place.photoUrl} title={place.title} subtitle={place.subtitle} />
    </div>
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
  // Atribuicao aguardando aceite além do limite volta para a fila.
  try {
    await expireAssignments(createServiceRoleClient(), manager.tenantId, manager.user.id);
  } catch {
    /* sem 0021/serviço: lista segue como esta */
  }
  const isWaiter = kind === "waiter";
  const title = isWaiter ? "Garçom" : "Entregas";
  const identity = isWaiter ? "action" : "route";
  const accentRing = "ring-[var(--kg-status-ready-dot)]";
  const fulfillment = isWaiter ? "table" : "delivery";
  let orders: OrderWithItems[] = [];
  let loadError: string | null = null;
  try {
    orders = await listOrders(client, manager.tenantId);
  } catch {
    loadError = "Não foi possível carregar os pedidos. Se a migration 0020 ainda não foi aplicada, aplique-a no SQL Editor.";
  }
  // Visuais (foto da mesa/área + miniaturas dos itens): tolerante a
  // falha — sem visuals a operação segue com placeholder/texto.
  let visuals: OrderVisuals = EMPTY_ORDER_VISUALS;
  try {
    visuals = await loadOrderVisuals(client, manager.tenantId);
  } catch {
    visuals = EMPTY_ORDER_VISUALS;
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
  // Alerta leva foto/rótulo do local só para o garçom (mesa);
  // entregador recebe os itens com miniaturas, sem foto de local.
  const alertPlace =
    alertOrder && isWaiter ? normalizedPlace(alertOrder, visuals) : null;
  // Sem área/rótulo, o título seria só "Mesa N" — já é o destino do
  // alerta, então não repete como rótulo do local.
  const alertPlaceLabel =
    alertPlace?.label ??
    (alertPlace && alertOrder && alertPlace.title !== `Mesa ${alertOrder.table_number ?? "?"}`
      ? alertPlace.title
      : null);

  const availabilityHint =
    availability === "available"
      ? mine.length > 0
        ? `${mine.length} entrega(s) com você. Você recebe novos pedidos automaticamente.`
        : "Você recebe pedidos automaticamente quando ficarem prontos."
      : availability === "busy"
        ? "Sem novos pedidos automáticos agora."
        : "Você não recebe pedidos automáticos.";

  return (
    <div className={`${pageIdentityClass(identity)} flex min-w-0 flex-col gap-4`}>
      {alertOrder && (
        <AssignmentAlert
          order={{
            id: alertOrder.id,
            destination: destination(alertOrder),
            summary: `${alertOrder.short_code ?? "Pedido"} · ${alertOrder.items
              .map((i) => `${i.quantity}x ${i.product_name ?? "Item"}`)
              .join(", ")} · ${formatBRL(alertOrder.total_cents)}`,
            deadlineAt: alertOrder.assignment_deadline_at,
            placePhotoUrl: alertPlace?.photoUrl ?? null,
            placeLabel: alertPlaceLabel,
            items: toVisualCheckItems(alertOrder.items, visuals),
          }}
          acceptLabel={isWaiter ? "Aceitar e indo levar" : "Aceitar e indo entregar"}
          acceptAction={startDeliveryAction}
          declineAction={declineAssignmentAction}
        />
      )}
      <IdentityHeader
        identity={identity}
        title={title}
        subtitle={isWaiter ? "Fila das mesas e suas entregas." : "Fila do delivery e suas entregas."}
      />

      {/* Disponibilidade UNIFICADA: um controle só, largura total,
          alvo grande; estado ativo preenchido e marcado. */}
      <section aria-label="Minha disponibilidade" className="min-w-0">
        <div
          className="grid w-full min-w-0 grid-cols-3 gap-1 rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] p-1 shadow-[var(--kg-shadow)]"
          role="group"
          aria-label="Minha disponibilidade"
        >
          {(Object.keys(AVAILABILITY_LABELS) as MemberAvailability[]).map((value) => (
            <form key={value} action={setAvailabilityAction} className="min-w-0">
              <input type="hidden" name="availability" value={value} />
              <button
                type="submit"
                aria-pressed={availability === value}
                className={`flex min-h-[52px] w-full min-w-0 items-center justify-center gap-1 break-words rounded-xl border px-1 py-2 text-center text-sm font-extrabold leading-tight transition-transform active:scale-[0.98] sm:text-base ${
                  availability === value ? `${AVAILABILITY_STYLES[value]} shadow-[var(--kg-shadow)]` : "border-transparent text-[var(--kg-muted)] hover:bg-[var(--kg-surface)] hover:text-[var(--kg-text)]"
                }`}
              >
                {availability === value && <span aria-hidden="true">✓</span>}
                {AVAILABILITY_LABELS[value]}
              </button>
            </form>
          ))}
        </div>
        <p className="mt-1.5 break-words text-sm leading-relaxed text-[var(--kg-muted)]" role="status">
          {availabilityHint}
        </p>
        <div className="mt-1 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <OperationAutoRefresh
            tenantId={manager.tenantId}
            watchIds={mine.map((o) => o.id)}
            label={isWaiter ? "Novo pedido para você levar à mesa!" : "Nova entrega para você!"}
            initialSignature={openOrdersSignature(orders, Date.now())}
          />
          <ShiftScreenLock />
        </div>
      </section>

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
        <section aria-label={isWaiter ? "Fila das mesas" : "Fila do delivery"} className="kg-rise kg-rise-1">
          <h2 className="flex flex-wrap items-center gap-2.5 text-lg font-extrabold tracking-tight text-[var(--kg-text)] sm:text-xl">
            {isWaiter ? "Fila das mesas" : "Fila do delivery"}
            <span className="kg-counter">
              {queueNew.length + queuePreparing.length}
            </span>
            <span className="h-px min-w-6 flex-1 bg-[var(--kg-border)]" aria-hidden="true" />
          </h2>
          <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
            {[...queueNew, ...queuePreparing].map((order) => {
              const actions = allowedOrderActions(manager.role, order, manager.member.id);
              return (
                <Card key={order.id} className={order.status === "received" ? "border-l-4 border-l-[var(--kg-status-new-dot)] ring-2 ring-[var(--kg-status-new-dot)]" : "border-l-4 border-l-[var(--kg-status-prep-dot)]"}>
                  <DestinationBlock order={order} isWaiter={isWaiter} />
                  {isWaiter && <WaiterPlacePhoto order={order} visuals={visuals} />}
                  <p className="mt-1.5 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
                    {order.short_code ?? "Pedido"} ·{" "}
                    <span className={`kg-badge ${order.status === "received" ? "kg-status-new border border-[var(--kg-status-new-dot)]" : order.status === "accepted" ? "bg-[var(--kg-surface-2)] text-[var(--kg-text)]" : "bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)]"}`}>
                      {order.status === "received" ? "novo" : order.status === "accepted" ? "aceito" : "preparando"}
                    </span>{" "}
                    · {formatDateTime(order.created_at)} · <strong className="tabular-nums text-[var(--kg-text)]">{formatBRL(order.total_cents)}</strong>
                  </p>
                  {/* Conferência visual: miniatura + quantidade/nome,
                      adicionais em destaque e obs. do item. */}
                  <div className="mt-3 min-w-0 border-t border-[var(--kg-border)] pt-3">
                    <ItemCheckList items={toVisualCheckItems(order.items, visuals)} />
                  </div>
                  <dl className="mt-3 space-y-1.5 break-words border-t border-[var(--kg-border)] pt-3 text-base leading-relaxed text-[var(--kg-text)]">
                    {order.customer_name && (
                      <div>Cliente: <strong>{order.customer_name}</strong>{order.customer_contact ? ` · ${order.customer_contact}` : ""}</div>
                    )}
                    <div>Pagamento: <strong>{order.payment_method ? PAYMENT_LABELS[order.payment_method] : "—"}</strong></div>
                    {order.notes && <div className="italic">Obs. do pedido: {order.notes}</div>}
                  </dl>
                  <p className="mt-3 break-words rounded-xl border border-[var(--kg-border)] bg-[var(--kg-surface-2)] px-3 py-2.5 text-base font-bold text-[var(--kg-text)]">{nextStepLabel(order)}</p>
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    {actions.includes("accept") && (
                      <form action={operateOrderAction} className="min-w-0 flex-1 basis-40">
                        <input type="hidden" name="order_id" value={order.id} />
                        <input type="hidden" name="action" value="accept" />
                        <input type="hidden" name="back_to" value={isWaiter ? "/manager/waiter" : "/manager/courier"} />
                        <Button type="submit" className="min-h-14 w-full whitespace-normal break-words px-4 py-3.5 text-lg">
                          {isWaiter ? "Aceitar pedido da mesa" : "Aceitar delivery"}
                        </Button>
                      </form>
                    )}
                    {actions.includes("nudge") && (
                      <form action={operateOrderAction} className="min-w-0 flex-1 basis-40">
                        <input type="hidden" name="order_id" value={order.id} />
                        <input type="hidden" name="action" value="nudge" />
                        <input type="hidden" name="back_to" value={isWaiter ? "/manager/waiter" : "/manager/courier"} />
                        <Button type="submit" variant="secondary" className="min-h-14 w-full whitespace-normal break-words px-4 py-3.5 text-lg">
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

      <section aria-label="Minhas entregas" className="kg-rise kg-rise-2">
        <h2 className="flex flex-wrap items-center gap-2.5 text-lg font-extrabold tracking-tight text-[var(--kg-text)] sm:text-xl">
          Minhas entregas
          <span className="kg-counter">
            {mine.length}
          </span>
          <span className="h-px min-w-6 flex-1 bg-[var(--kg-border)]" aria-hidden="true" />
        </h2>
        {mine.length === 0 && !loadError ? (
          <div className="kg-empty mt-3 text-base">
            <p className="font-bold text-[var(--kg-text)]">Nenhum pedido atribuído a você agora.</p>
            <p className="mt-1">
              {availability !== "available"
                ? "Fique Disponível para receber automaticamente quando um pedido ficar pronto."
                : "Quando um pedido ficar pronto, ele aparece aqui e apita."}
            </p>
          </div>
        ) : (
          <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
            {mine.map((order) => (
              <Card key={order.id} className={`kg-pop border-l-4 border-l-[var(--kg-status-ready-dot)] ring-2 ${accentRing}`}>
                <DestinationBlock order={order} isWaiter={isWaiter} />
                {isWaiter && <WaiterPlacePhoto order={order} visuals={visuals} />}
                <p className="mt-1.5 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
                  {order.short_code ?? "Pedido"} · <span className="kg-badge kg-status-ready">pronto</span> ·{" "}
                  {formatDateTime(order.created_at)} · <strong className="tabular-nums text-[var(--kg-text)]">{formatBRL(order.total_cents)}</strong>
                </p>
                {/* Conferência visual antes de sair: miniatura +
                    quantidade/nome, adicionais em destaque, obs. */}
                <div className="mt-3 min-w-0 border-t border-[var(--kg-border)] pt-3">
                  <ItemCheckList items={toVisualCheckItems(order.items, visuals)} />
                </div>
                <dl className="mt-3 space-y-1.5 break-words border-t border-[var(--kg-border)] pt-3 text-base leading-relaxed text-[var(--kg-text)]">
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
                    <form action={startDeliveryAction} className="min-w-0 flex-1 basis-36">
                      <input type="hidden" name="order_id" value={order.id} />
                      <Button type="submit" className="min-h-16 w-full whitespace-normal break-words px-4 py-4 text-xl">
                        {isWaiter ? "Indo levar" : "Indo entregar"}
                      </Button>
                    </form>
                  ) : (
                    <p className="flex min-h-16 min-w-0 flex-1 basis-36 items-center justify-center break-words rounded-2xl border border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] px-4 py-3 text-center text-lg font-extrabold text-[var(--kg-status-new-fg)]">
                      {isWaiter ? "Levando para a mesa…" : "Saiu para entrega…"}
                    </p>
                  )}
                  <form action={completeDeliveryAction} className="min-w-0 flex-1 basis-36">
                    <input type="hidden" name="order_id" value={order.id} />
                    <Button type="submit" variant={order.delivery_started_at ? "primary" : "secondary"} className="min-h-16 w-full whitespace-normal break-words px-4 py-4 text-xl">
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
        <section aria-label="Aguardando responsável" className="kg-rise kg-rise-3">
          <h2 className="flex flex-wrap items-center gap-2.5 text-lg font-extrabold tracking-tight text-[var(--kg-text)] sm:text-xl">
            Aguardando {isWaiter ? "garçom" : "entregador"}
            <span className="kg-status-new inline-flex min-w-8 items-center justify-center rounded-full border border-[var(--kg-status-new-dot)] px-2.5 py-0.5 text-base font-extrabold tabular-nums">
              {waiting.length}
            </span>
            <span className="h-px min-w-6 flex-1 bg-[var(--kg-border)]" aria-hidden="true" />
          </h2>
          <p className="mt-1.5 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
            {canTakeMore
              ? maxSimultaneous === 2 && mine.length === 1
                ? "Você pode pegar um segundo pedido para levar junto."
                : "Você pode pegar um destes pedidos."
              : maxSimultaneous === 1
                ? "Você já está com uma entrega. O dono pode permitir 2 simultâneas em Configurações > Operação."
                : "Você já está no limite de entregas simultâneas."}
          </p>
          <div className="mt-3 grid min-w-0 gap-4 md:grid-cols-2">
            {waiting.map((order) => (
              <Card key={order.id} className="border-l-4 border-l-[var(--kg-status-new-dot)] ring-1 ring-[var(--kg-status-new-dot)]">
                <DestinationBlock order={order} isWaiter={isWaiter} />
                {isWaiter && <WaiterPlacePhoto order={order} visuals={visuals} />}
                <p className="mt-1.5 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
                  {order.short_code ?? "Pedido"} · {order.items.map((i) => `${i.quantity}x ${i.product_name ?? "Item"}`).join(", ")}
                </p>
                {/* Miniaturas compactas para decidir pegar de relance;
                    o texto acima segue como leitura completa. */}
                <div className="mt-3 min-w-0">
                  <ItemThumbStrip items={toVisualCheckItems(order.items, visuals)} />
                </div>
                {canTakeMore && (
                  <form action={takeReadyOrderAction} className="mt-3">
                    <input type="hidden" name="order_id" value={order.id} />
                    <Button type="submit" className="min-h-14 w-full whitespace-normal break-words px-4 py-3.5 text-lg">Pegar este pedido</Button>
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
