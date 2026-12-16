"use client";

/**
 * FOOD ORDER - confirmacao e acompanhamento do cliente (polling).
 * UX 2026-12-15: cada status tem visual e mensagem proprios; concluido
 * vira tela de conclusao de verdade (agradecimento, resumo, avaliacao
 * 1-5 uma vez, voltar ao cardapio, pedir de novo); cancelado tem tela
 * propria com volta; cliente cancela sozinho enquanto "recebido", com
 * modal de confirmacao; depois do aceite, texto honesto.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBRL } from "@/lib/format";
import {
  canCustomerCancel,
  canRateOrder,
  lastMenuStorageKey,
  parseLastMenuPath,
} from "@/modules/orders/customer";
import {
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  type OrderStatus,
  type OrderWithItems,
  type ReorderLine,
} from "@/modules/orders/types";

const STATUS_FLOW: OrderStatus[] = ["received", "accepted", "preparing", "completed"];

const STATUS_MESSAGES: Record<OrderStatus, { title: string; text: string }> = {
  received: {
    title: "Pedido recebido",
    text: "O restaurante ja ve seu pedido e vai confirmar em instantes.",
  },
  accepted: {
    title: "Pedido aceito",
    text: "O restaurante aceitou seu pedido. Ja ja comeca o preparo.",
  },
  preparing: {
    title: "Preparando",
    text: "Seu pedido esta sendo preparado com capricho.",
  },
  completed: {
    title: "Pedido concluido. Obrigado!",
    text: "Esperamos que tenha gostado. Volte sempre!",
  },
  cancelled: {
    title: "Pedido cancelado",
    text: "Este pedido foi cancelado e nao sera preparado.",
  },
};

function Stars({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange?: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex justify-center gap-1" role={onChange ? "radiogroup" : undefined} aria-label="Avaliacao">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={disabled || !onChange}
          onClick={() => onChange?.(star)}
          role={onChange ? "radio" : undefined}
          aria-checked={onChange ? value === star : undefined}
          aria-label={`${star} estrela${star > 1 ? "s" : ""}`}
          className={`text-4xl leading-none ${star <= value ? "text-amber-500" : "text-neutral-300"} ${onChange && !disabled ? "cursor-pointer" : "cursor-default"}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function OrderTracking({ token }: { token: string }) {
  const [order, setOrder] = useState<OrderWithItems | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSending, setRatingSending] = useState(false);
  const [ratingDone, setRatingDone] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [reorderNotice, setReorderNotice] = useState<string | null>(null);
  const cancelConfirmRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${token}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Pedido nao encontrado. Confira o link.");
        return;
      }
      setOrder((await res.json()) as OrderWithItems);
      setError(null);
    } catch {
      setError("Sem conexao para atualizar o status.");
    }
  }, [token]);

  const isFinal = order?.status === "completed" || order?.status === "cancelled";

  useEffect(() => {
    load();
    if (isFinal) return;
    const timer = window.setInterval(load, 8000);
    return () => window.clearInterval(timer);
  }, [load, isFinal]);

  useEffect(() => {
    if (confirmCancel) cancelConfirmRef.current?.focus();
  }, [confirmCancel]);

  useEffect(() => {
    if (!confirmCancel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirmCancel(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmCancel]);

  if (!order) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Seu pedido</h1>
        <p className="mt-3 text-neutral-600">{error ?? "Carregando..."}</p>
      </main>
    );
  }

  const tenantSlug = order.tenant_slug ?? null;
  const menuHref = (() => {
    if (!tenantSlug) return "/";
    try {
      return parseLastMenuPath(window.localStorage.getItem(lastMenuStorageKey(tenantSlug)), tenantSlug);
    } catch {
      return `/menu/${tenantSlug}`;
    }
  })();

  async function doCancel() {
    setCancelling(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${token}/cancel`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: cancelReason.trim() || null }),
      });
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setActionError(payload?.error ?? "Nao foi possivel cancelar agora.");
        setConfirmCancel(false);
        await load();
        return;
      }
      setConfirmCancel(false);
      await load();
    } catch {
      setActionError("Sem conexao para cancelar. Tente de novo.");
    } finally {
      setCancelling(false);
    }
  }

  async function doRate() {
    if (rating < 1) {
      setActionError("Escolha de 1 a 5 estrelas para avaliar.");
      return;
    }
    setRatingSending(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${token}/rating`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rating, comment: ratingComment.trim() || null }),
      });
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setActionError(payload?.error ?? "Nao foi possivel enviar a avaliacao.");
        await load();
        return;
      }
      setRatingDone(true);
      await load();
    } catch {
      setActionError("Sem conexao para enviar a avaliacao. Tente de novo.");
    } finally {
      setRatingSending(false);
    }
  }

  async function doReorder() {
    setReordering(true);
    setActionError(null);
    setReorderNotice(null);
    try {
      const res = await fetch(`/api/orders/${token}/reorder`, { method: "POST" });
      const payload = (await res.json().catch(() => null)) as {
        tenantSlug?: string | null;
        lines?: ReorderLine[];
        skipped?: string[];
        error?: string;
      } | null;
      if (!res.ok || !payload?.lines) {
        setActionError(payload?.error ?? "Nao foi possivel repetir o pedido agora.");
        return;
      }
      const slug = payload.tenantSlug ?? tenantSlug;
      if (!slug || payload.lines.length === 0) {
        setActionError(
          "Nenhum item deste pedido esta disponivel agora. Veja o cardapio para escolher de novo.",
        );
        return;
      }
      const cartKey = `katagrowth-cart-${slug}`;
      let existing: unknown[] = [];
      try {
        const raw = window.localStorage.getItem(cartKey);
        if (raw) existing = JSON.parse(raw) as unknown[];
      } catch {
        existing = [];
      }
      const newLines = payload.lines.map((line) => ({ ...line, key: crypto.randomUUID() }));
      try {
        window.localStorage.setItem(cartKey, JSON.stringify([...existing, ...newLines]));
      } catch {
        /* sem storage: segue para o cardapio */
      }
      if (payload.skipped && payload.skipped.length > 0) {
        setReorderNotice(
          `Itens indisponiveis ficaram de fora: ${payload.skipped.join(", ")}. Revise o carrinho no cardapio.`,
        );
        window.setTimeout(() => {
          window.location.href = menuHref;
        }, 2500);
        return;
      }
      window.location.href = menuHref;
    } catch {
      setActionError("Sem conexao para repetir o pedido. Tente de novo.");
    } finally {
      setReordering(false);
    }
  }

  const stepIndex = STATUS_FLOW.indexOf(order.status);
  const message = STATUS_MESSAGES[order.status];
  const alreadyRated = order.rating !== null && order.rating !== undefined;

  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <div className="text-center">
        {order.tenant_name && <p className="text-sm font-semibold text-neutral-500">{order.tenant_name}</p>}
        <p className="mt-1 text-sm font-medium text-neutral-500">Pedido {order.short_code ?? ""}</p>
        <div aria-live="polite">
          {order.status === "completed" && (
            <p className="mx-auto mt-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-600 text-3xl font-bold text-white" aria-hidden="true">
              ✓
            </p>
          )}
          {order.status === "cancelled" && (
            <p className="mx-auto mt-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-3xl font-bold text-red-700" aria-hidden="true">
              ✕
            </p>
          )}
          <h1 className="mt-3 text-3xl font-bold">{message.title}</h1>
          <p className="mt-2 text-neutral-600">{message.text}</p>
        </div>
        <p className="mt-3 font-medium text-neutral-700">
          {FULFILLMENT_LABELS[order.fulfillment]}
          {order.fulfillment === "table" && order.table_number !== null ? ` · Mesa ${order.table_number}` : ""}
        </p>
        {order.fulfillment === "delivery" && order.delivery_address && (
          <p className="mt-1 text-sm text-neutral-600">Entrega: {order.delivery_address}</p>
        )}
        {order.status === "cancelled" && (
          <p className="mt-2 text-sm text-neutral-600">
            {order.cancelled_by === "customer"
              ? "Cancelado por voce."
              : order.cancelled_by === "restaurant"
                ? "Cancelado pelo restaurante."
                : ""}
            {order.cancel_reason ? ` Motivo: ${order.cancel_reason}` : ""}
          </p>
        )}
      </div>

      {order.status !== "cancelled" && (
        <ol className="mt-8 flex items-center justify-between" aria-label="Status do pedido">
          {STATUS_FLOW.map((status, i) => (
            <li key={status} className="flex flex-1 flex-col items-center gap-1 text-center">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${i <= stepIndex ? "bg-green-600 text-white" : "bg-neutral-200 text-neutral-500"}`}
              >
                {i < stepIndex || order.status === "completed" ? "✓" : i + 1}
              </span>
              <span className={`text-xs ${i <= stepIndex ? "font-semibold" : "text-neutral-500"}`}>
                {ORDER_STATUS_LABELS[status]}
              </span>
            </li>
          ))}
        </ol>
      )}
      {!isFinal && (
        <p className="mt-3 text-center text-xs text-neutral-500">Esta pagina atualiza sozinha. Guarde o link para acompanhar.</p>
      )}

      <section className="mt-8 rounded-2xl border border-neutral-200 p-4" aria-label="Resumo">
        <h2 className="font-semibold">Resumo</h2>
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {order.items.map((item) => (
            <li key={item.id}>
              <div className="flex justify-between gap-3">
                <span>
                  {item.quantity}x {item.product_name ?? "Item"}
                </span>
                <span>
                  {formatBRL(
                    (item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity,
                  )}
                </span>
              </div>
              {item.addons.map((a) => (
                <p key={a.id} className="text-xs text-neutral-600">
                  + {a.addon_name ?? "Adicional"}
                  {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
                </p>
              ))}
              {item.note && <p className="text-xs italic text-neutral-500">Obs.: {item.note}</p>}
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-neutral-200 pt-3 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatBRL(order.subtotal_cents)}</dd>
          </div>
          {order.delivery_fee_cents > 0 && (
            <div className="flex justify-between">
              <dt>Taxa de entrega</dt>
              <dd>{formatBRL(order.delivery_fee_cents)}</dd>
            </div>
          )}
          <div className="flex justify-between text-base font-bold">
            <dt>Total</dt>
            <dd>{formatBRL(order.total_cents)}</dd>
          </div>
          {order.payment_method && (
            <p className="pt-1 text-xs text-neutral-500">
              Pagamento: {PAYMENT_LABELS[order.payment_method]} — direto com o restaurante.
            </p>
          )}
        </dl>
      </section>

      {order.status === "completed" && (
        <section className="mt-6 rounded-2xl border border-neutral-200 p-4 text-center" aria-label="Avaliacao">
          {alreadyRated || ratingDone ? (
            <>
              <h2 className="font-semibold">Sua avaliacao</h2>
              <div className="mt-2">
                <Stars value={order.rating ?? rating} disabled />
              </div>
              <p className="mt-2 text-sm text-neutral-600">Obrigado por avaliar!</p>
            </>
          ) : canRateOrder(order.status, order.rating) ? (
            <>
              <h2 className="font-semibold">Como foi seu pedido?</h2>
              <div className="mt-3">
                <Stars value={rating} onChange={setRating} disabled={ratingSending} />
              </div>
              <label className="mt-3 block text-left text-sm font-semibold">
                Comentario (opcional)
                <input
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  maxLength={500}
                  placeholder="Conte como foi..."
                  className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-base font-normal"
                />
              </label>
              <button
                type="button"
                onClick={doRate}
                disabled={ratingSending || rating < 1}
                className="mt-3 w-full rounded-full bg-neutral-900 px-4 py-3 font-semibold text-white disabled:opacity-50"
              >
                {ratingSending ? "Enviando avaliacao..." : "Enviar avaliacao"}
              </button>
            </>
          ) : null}
        </section>
      )}

      {actionError && (
        <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-center text-sm text-red-800" role="alert">
          {actionError}
        </p>
      )}
      {reorderNotice && (
        <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-center text-sm text-amber-900" role="status">
          {reorderNotice}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2">
        {(order.status === "completed" || order.status === "cancelled") && (
          <button
            type="button"
            onClick={doReorder}
            disabled={reordering}
            className="w-full rounded-full bg-neutral-900 px-4 py-3.5 font-semibold text-white disabled:opacity-50"
          >
            {reordering ? "Montando seu carrinho..." : "Pedir de novo"}
          </button>
        )}
        <a
          href={menuHref}
          className="w-full rounded-full border border-neutral-300 px-4 py-3.5 text-center font-semibold text-neutral-900"
        >
          Voltar ao cardapio
        </a>
        {canCustomerCancel(order.status) && (
          <button
            type="button"
            onClick={() => setConfirmCancel(true)}
            className="w-full rounded-full px-4 py-2.5 text-sm font-semibold text-red-700 underline underline-offset-2"
          >
            Cancelar pedido
          </button>
        )}
        {(order.status === "accepted" || order.status === "preparing") && (
          <p className="text-center text-xs text-neutral-500">
            O restaurante ja aceitou seu pedido. Para cancelar agora, fale direto com o restaurante.
          </p>
        )}
      </div>

      {error && !isFinal && <p className="mt-3 text-center text-sm text-amber-700">{error}</p>}

      {confirmCancel && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-title"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 text-neutral-900 sm:rounded-3xl">
            <h2 id="cancel-title" className="text-lg font-bold">
              Cancelar este pedido?
            </h2>
            <p className="mt-2 text-sm text-neutral-600">
              O restaurante ainda nao aceitou, entao o cancelamento e imediato e sem custo. Depois
              de cancelado, nao da para desfazer — seria preciso fazer um novo pedido.
            </p>
            <label className="mt-4 block text-sm font-semibold">
              Motivo (opcional)
              <input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                maxLength={200}
                placeholder="Ex.: pedi errado, mudei de ideia..."
                className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-base font-normal"
              />
            </label>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                ref={cancelConfirmRef}
                onClick={doCancel}
                disabled={cancelling}
                className="w-full rounded-full bg-red-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
              >
                {cancelling ? "Cancelando..." : "Sim, cancelar pedido"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                disabled={cancelling}
                className="w-full rounded-full border border-neutral-300 px-4 py-3 font-semibold"
              >
                Nao, manter pedido
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
