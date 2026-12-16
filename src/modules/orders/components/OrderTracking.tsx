"use client";

/**
 * FOOD ORDER - confirmação e acompanhamento do cliente (polling).
 * UX 2026-12-15: cada status tem visual e mensagem próprios; concluído
 * vira tela de conclusão de verdade (agradecimento, resumo, avaliação
 * 1–5 uma vez, voltar ao cardápio, pedir de novo); cancelado tem tela
 * própria com volta; cliente cancela sozinho enquanto "recebido", com
 * modal de confirmação; depois do aceite, texto honesto.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { formatBRL } from "@/lib/format";
import {
  canCustomerCancel,
  canRateOrder,
  lastMenuStorageKey,
  parseLastMenuPath,
  trackingMessage,
} from "@/modules/orders/customer";
import {
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  type OrderStatus,
  type OrderWithItems,
  type ReorderLine,
} from "@/modules/orders/types";

const STATUS_FLOW: OrderStatus[] = ["received", "accepted", "preparing", "ready", "completed"];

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
    <div className="flex justify-center gap-1" role={onChange ? "radiogroup" : undefined} aria-label="Avaliação">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={disabled || !onChange}
          onClick={() => onChange?.(star)}
          role={onChange ? "radio" : undefined}
          aria-checked={onChange ? value === star : undefined}
          aria-label={`${star} estrela${star > 1 ? "s" : ""}`}
          className={`flex h-12 w-11 items-center justify-center text-4xl leading-none transition-transform ${star <= value ? "text-amber-500" : "text-ink-200"} ${onChange && !disabled ? "cursor-pointer active:scale-90" : "cursor-default"}`}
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
        setError("Pedido não encontrado. Confira o link.");
        return;
      }
      setOrder((await res.json()) as OrderWithItems);
      setError(null);
    } catch {
      setError("Sem conexão para atualizar o status.");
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
      <main className="relative min-h-screen overflow-hidden bg-cream-50">
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
          style={{ background: "radial-gradient(540px 300px at 50% -12%, rgb(34 163 95 / .18), transparent 65%)" }}
        />
        <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col items-center justify-center px-5 py-16 text-center">
          {!error && (
            <span className="h-12 w-12 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" aria-hidden="true" />
          )}
          <h1 className="kg-title mt-6">Seu pedido</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-600" role="status">
            {error ?? "Carregando seu pedido…"}
          </p>
        </div>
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
        setActionError(payload?.error ?? "Não foi possível cancelar agora.");
        setConfirmCancel(false);
        await load();
        return;
      }
      setConfirmCancel(false);
      await load();
    } catch {
      setActionError("Sem conexão para cancelar. Tente de novo.");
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
        setActionError(payload?.error ?? "Não foi possível enviar a avaliação.");
        await load();
        return;
      }
      setRatingDone(true);
      await load();
    } catch {
      setActionError("Sem conexão para enviar a avaliação. Tente de novo.");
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
        setActionError(payload?.error ?? "Não foi possível repetir o pedido agora.");
        return;
      }
      const slug = payload.tenantSlug ?? tenantSlug;
      if (!slug || payload.lines.length === 0) {
        setActionError(
          "Nenhum item deste pedido está disponível agora. Veja o cardápio para escolher de novo.",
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
        /* sem storage: segue para o cardápio */
      }
      if (payload.skipped && payload.skipped.length > 0) {
        setReorderNotice(
          `Itens indisponíveis ficaram de fora: ${payload.skipped.join(", ")}. Revise o carrinho no cardápio.`,
        );
        window.setTimeout(() => {
          window.location.href = menuHref;
        }, 2500);
        return;
      }
      window.location.href = menuHref;
    } catch {
      setActionError("Sem conexão para repetir o pedido. Tente de novo.");
    } finally {
      setReordering(false);
    }
  }

  const stepIndex = STATUS_FLOW.indexOf(order.status);
  const message = trackingMessage(order);
  const alreadyRated = order.rating !== null && order.rating !== undefined;

  const heroTone =
    order.status === "cancelled"
      ? "bg-gradient-to-b from-red-50 to-white border-red-100"
      : order.status === "completed"
        ? "bg-gradient-to-b from-brand-50 to-white border-brand-100"
        : "bg-white border-ink-100/80";
  return (
    <main className="relative min-h-screen overflow-hidden bg-cream-50">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{ background: "radial-gradient(560px 300px at 50% -12%, rgb(34 163 95 / .16), transparent 65%)" }}
      />
      <div className="relative mx-auto w-full max-w-lg animate-fade-up px-4 py-8 pb-12">
      <section className={`rounded-[28px] border px-5 py-7 text-center shadow-soft ${heroTone}`} aria-label="Status do pedido">
        {order.tenant_name && (
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-ink-500">{order.tenant_name}</p>
        )}
        {order.short_code && (
          <p className="mt-2 inline-block rounded-full bg-ink-950 px-3.5 py-1 text-xs font-extrabold tracking-wide text-white">
            Pedido {order.short_code}
          </p>
        )}
        <div aria-live="polite">
          {order.status === "completed" && (
            <p className="mx-auto mt-5 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-b from-brand-400 to-brand-600 text-4xl font-extrabold text-white shadow-glow ring-8 ring-brand-100" aria-hidden="true">
              ✓
            </p>
          )}
          {order.status === "cancelled" && (
            <p className="mx-auto mt-5 flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-3xl font-bold text-red-700 ring-8 ring-red-50" aria-hidden="true">
              ✕
            </p>
          )}
          {!isFinal && (
            <p className="mx-auto mt-5 flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 ring-8 ring-brand-50/60" aria-hidden="true">
              <span className="relative flex h-4 w-4">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-60" />
                <span className="relative inline-flex h-4 w-4 rounded-full bg-brand-600" />
              </span>
            </p>
          )}
          <h1 className="mt-4 text-[32px] font-extrabold leading-tight tracking-tight text-ink-950">{message.title}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-600">{message.text}</p>
        </div>
        <p className="mt-4 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-cream-100 px-4 py-1.5 text-sm font-bold text-ink-800">
          {FULFILLMENT_LABELS[order.fulfillment]}
          {order.fulfillment === "table" && order.table_number !== null ? ` · Mesa ${order.table_number}` : ""}
        </p>
        {order.fulfillment === "delivery" && order.delivery_address && (
          <p className="mt-2.5 text-sm text-ink-600">Entrega: {order.delivery_address}</p>
        )}
        {order.status === "cancelled" && (
          <p className="mt-2.5 text-sm text-ink-600">
            {order.cancelled_by === "customer"
              ? "Cancelado por você."
              : order.cancelled_by === "restaurant"
                ? "Cancelado pelo restaurante."
                : ""}
            {order.cancel_reason ? ` Motivo: ${order.cancel_reason}` : ""}
          </p>
        )}
      </section>

      {order.status !== "cancelled" && (
        <section className="mt-4 rounded-[28px] border border-ink-100/80 bg-white px-4 py-5 shadow-soft" aria-label="Progresso do pedido">
          <ol className="relative flex items-start justify-between" aria-label="Status do pedido">
            <span className="absolute left-[10%] right-[10%] top-5 h-1 -translate-y-1/2 rounded-full bg-ink-100" aria-hidden="true" />
            <span
              className="absolute left-[10%] top-5 h-1 -translate-y-1/2 rounded-full bg-gradient-to-r from-brand-500 to-brand-600 transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(80, (stepIndex / (STATUS_FLOW.length - 1)) * 80))}%` }}
              aria-hidden="true"
            />
            {STATUS_FLOW.map((status, i) => (
              <li key={status} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold ring-4 transition-colors ${
                    i <= stepIndex
                      ? "bg-gradient-to-b from-brand-400 to-brand-600 text-white ring-brand-100"
                      : "bg-white text-ink-400 ring-ink-50"
                  } ${i === stepIndex && !isFinal ? "shadow-glow" : ""}`}
                  aria-current={i === stepIndex ? "step" : undefined}
                >
                  {i < stepIndex || order.status === "completed" ? "✓" : i + 1}
                </span>
                <span className={`text-[11px] leading-tight ${i <= stepIndex ? "font-bold text-ink-900" : "text-ink-500"}`}>
                  {ORDER_STATUS_LABELS[status]}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {!isFinal && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-ink-500"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500" aria-hidden="true" />Esta página atualiza sozinha. Guarde o link para acompanhar.</p>
      )}

      <section className="mt-4 rounded-[28px] border border-dashed border-ink-200 bg-white p-5 shadow-soft" aria-label="Resumo">
        <h2 className="flex items-center justify-between font-extrabold tracking-tight">Resumo do pedido{order.short_code && <span className="text-xs font-bold text-ink-400">{order.short_code}</span>}</h2>
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {order.items.map((item) => (
            <li key={item.id}>
              <div className="flex justify-between gap-3">
                <span>
                  {item.quantity}x {item.product_name ?? "Item"}
                </span>
                <span className="font-semibold tabular-nums">
                  {formatBRL(
                    (item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity,
                  )}
                </span>
              </div>
              {item.addons.map((a) => (
                <p key={a.id} className="text-xs text-ink-600">
                  + {a.addon_name ?? "Adicional"}
                  {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
                </p>
              ))}
              {item.note && <p className="text-xs italic text-ink-500">Obs.: {item.note}</p>}
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-ink-100 pt-3 text-sm">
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
            <p className="pt-1 text-xs text-ink-500">
              Pagamento: {PAYMENT_LABELS[order.payment_method]} — direto com o restaurante.
            </p>
          )}
        </dl>
      </section>

      {order.status === "completed" && (
        <section className="mt-4 rounded-[28px] border border-amber-200/80 bg-gradient-to-b from-amber-50 to-white p-5 text-center shadow-soft" aria-label="Avaliação">
          {alreadyRated || ratingDone ? (
            <>
              <h2 className="font-extrabold tracking-tight">Sua avaliação</h2>
              <div className="mt-2">
                <Stars value={order.rating ?? rating} disabled />
              </div>
              <p className="mt-2 text-sm text-ink-600">Obrigado por avaliar!</p>
            </>
          ) : canRateOrder(order.status, order.rating) ? (
            <>
              <h2 className="font-extrabold tracking-tight">Como foi seu pedido?</h2>
              <div className="mt-3">
                <Stars value={rating} onChange={setRating} disabled={ratingSending} />
              </div>
              <label className="mt-3 block text-left text-sm font-semibold">
                Comentário (opcional)
                <input
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  maxLength={500}
                  placeholder="Conte como foi…"
                  className="kg-input mt-1 font-normal"
                />
              </label>
              <button
                type="button"
                onClick={doRate}
                disabled={ratingSending || rating < 1}
                className="mt-3 min-h-12 w-full rounded-full bg-gradient-to-b from-accent-400 to-accent-600 px-4 py-3 font-extrabold text-ink-950 transition-transform active:scale-[0.99] disabled:opacity-50"
              >
                {ratingSending ? "Enviando avaliação…" : "Enviar avaliação"}
              </button>
            </>
          ) : null}
        </section>
      )}

      {actionError && (
        <p className="kg-alert-error mt-4 text-center" role="alert">
          {actionError}
        </p>
      )}
      {reorderNotice && (
        <p className="kg-alert-warn mt-4 text-center" role="status">
          {reorderNotice}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2">
        {(order.status === "completed" || order.status === "cancelled") && (
          <button
            type="button"
            onClick={doReorder}
            disabled={reordering}
            className="min-h-14 w-full rounded-full bg-gradient-to-b from-brand-400 to-brand-600 px-4 py-3.5 text-base font-extrabold text-white shadow-glow transition-transform active:scale-[0.99] disabled:opacity-50"
          >
            {reordering ? "Montando seu carrinho…" : "Pedir de novo"}
          </button>
        )}
        <a
          href={menuHref}
          className="flex min-h-12 w-full items-center justify-center rounded-full border border-ink-200 bg-white px-4 py-3.5 text-center font-bold text-ink-950 transition-transform active:scale-[0.99]"
        >
          Voltar ao cardápio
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
        {(order.status === "accepted" || order.status === "preparing" || order.status === "ready") && (
          <p className="text-center text-xs text-ink-500">
            O restaurante já aceitou seu pedido. Para cancelar agora, fale direto com o restaurante.
          </p>
        )}
      </div>

      {error && !isFinal && <p className="mt-3 text-center text-sm text-amber-700">{error}</p>}

      {confirmCancel && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink-950/60 backdrop-blur-[2px] sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-title"
        >
          <div className="w-full max-w-md animate-fade-up rounded-t-[28px] bg-white p-5 text-ink-950 shadow-pop sm:rounded-[28px]">
            <h2 id="cancel-title" className="kg-section-title">
              Cancelar este pedido?
            </h2>
            <p className="mt-2 text-sm text-ink-600">
              O restaurante ainda não aceitou, então o cancelamento é imediato e sem custo. Depois
              de cancelado, não dá para desfazer — seria preciso fazer um novo pedido.
            </p>
            <label className="mt-4 block text-sm font-semibold">
              Motivo (opcional)
              <input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                maxLength={200}
                placeholder="Ex.: pedi errado, mudei de ideia…"
                className="kg-input mt-1 font-normal"
              />
            </label>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                ref={cancelConfirmRef}
                onClick={doCancel}
                disabled={cancelling}
                className="min-h-12 w-full rounded-full bg-red-600 px-4 py-3 font-extrabold text-white transition-transform active:scale-[0.99] disabled:opacity-50"
              >
                {cancelling ? "Cancelando…" : "Sim, cancelar pedido"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                disabled={cancelling}
                className="min-h-12 w-full rounded-full border border-ink-200 px-4 py-3 font-bold"
              >
                Não, manter pedido
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </main>
  );
}
