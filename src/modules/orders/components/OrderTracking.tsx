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
import { formatBRL, formatDateTime } from "@/lib/format";
import { elapsedMinutes, formatElapsed } from "@/modules/orders/active-view";
import {
  activeOrderStorageKey,
  canCustomerCancel,
  canRateOrder,
  canReportOrderIssue,
  lastMenuStorageKey,
  ORDER_HISTORY_KEY,
  ORDER_ISSUE_CATEGORIES,
  ORDER_ISSUE_LABELS,
  parseLastMenuPath,
  parseOrderHistory,
  serializeSavedOrder,
  trackingMessage,
  trackingStepLabels,
  upsertOrderHistory,
  validateOrderIssue,
} from "@/modules/orders/customer";
import {
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  type OrderIssue,
  type OrderIssueCategory,
  type OrderStatus,
  type OrderWithItems,
  type ReorderLine,
} from "@/modules/orders/types";
import { useAdaptivePoll } from "@/modules/orders/components/useAdaptivePolling";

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
          className={`flex h-12 w-11 items-center justify-center text-4xl leading-none transition-transform ${star <= value ? "text-amber-800" : "text-ink-600"} ${onChange && !disabled ? "cursor-pointer active:scale-90" : "cursor-default"}`}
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
  const [issueCategory, setIssueCategory] = useState<OrderIssueCategory | null>(null);
  const [issueMessage, setIssueMessage] = useState("");
  const [issueSending, setIssueSending] = useState(false);
  const [issueSent, setIssueSent] = useState<OrderIssue | null>(null);
  const [issueEditing, setIssueEditing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch(`/api/orders/${token}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Pedido não encontrado. Confira o link.");
        return false;
      }
      const next = (await res.json()) as OrderWithItems;
      // Sem mudanca (status/updated_at iguais), não re-renderiza.
      setOrder((prev) =>
        prev && prev.status === next.status && prev.updated_at === next.updated_at
          ? prev
          : next,
      );
      setError(null);
      return true;
    } catch {
      setError("Sem conexão para atualizar o status.");
      return false;
    }
  }, [token]);

  const isFinal = order?.status === "completed" || order?.status === "cancelled";

  // Adaptativo: aba oculta pausa, volta com poll imediato, erro com
  // backoff (8s -> 16s -> 30s); status final para de vez (P0-1).
  useAdaptivePoll(load, 8000, !isFinal);

  // Relógio do "há X min" sem depender de mudança de status.
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Pedido salvo no aparelho: faixa "Acompanhar pedido" no cardápio
  // e "Meus pedidos" encontram este pedido sem o link solto.
  useEffect(() => {
    if (!order?.tenant_slug) return;
    try {
      const saved = {
        token,
        tenantSlug: order.tenant_slug,
        shortCode: order.short_code ?? null,
        placedAt: order.created_at,
      };
      window.localStorage.setItem(
        activeOrderStorageKey(order.tenant_slug),
        serializeSavedOrder(saved),
      );
      window.localStorage.setItem(
        ORDER_HISTORY_KEY,
        JSON.stringify(
          upsertOrderHistory(
            parseOrderHistory(window.localStorage.getItem(ORDER_HISTORY_KEY)),
            saved,
          ),
        ),
      );
    } catch {
      /* sem storage: acompanhamento segue pelo link */
    }
  }, [order?.tenant_slug, order?.short_code, order?.created_at, token]);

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
      <main className="relative min-h-screen overflow-hidden bg-[var(--kg-bg)] text-[var(--kg-text)]">
        <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col items-center justify-center px-5 py-16 text-center">
          {!error && (
            <span className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--kg-border)] border-t-[var(--kg-primary)]" aria-hidden="true" />
          )}
          <h1 className="kg-title mt-6">Seu pedido</h1>
          <p className="mt-3 text-base leading-relaxed text-[var(--kg-muted)]" role="status">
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

  async function doReportIssue() {
    const validationError = validateOrderIssue(issueCategory, issueMessage);
    if (validationError || !issueCategory) {
      setActionError(validationError ?? "Escolha o que aconteceu com o pedido.");
      return;
    }
    setIssueSending(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${token}/issue`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ category: issueCategory, message: issueMessage.trim() || null }),
      });
      const payload = (await res.json().catch(() => null)) as {
        issue?: OrderIssue;
        error?: string;
      } | null;
      if (!res.ok || !payload?.issue) {
        setActionError(payload?.error ?? "Não foi possível enviar o relato agora.");
        return;
      }
      setIssueSent(payload.issue);
      setIssueEditing(false);
      await load();
    } catch {
      setActionError("Sem conexão para enviar o relato. Tente de novo.");
    } finally {
      setIssueSending(false);
    }
  }

  const stepIndex = STATUS_FLOW.indexOf(order.status);
  const stepLabels = trackingStepLabels(order.fulfillment);
  const currentIssue = issueSent ?? order.issue ?? null;
  const message = trackingMessage(order);
  const alreadyRated = order.rating !== null && order.rating !== undefined;

  const heroTone =
    order.status === "cancelled"
      ? "bg-red-50 border-red-300"
      : order.status === "completed"
        ? "bg-brand-50 border-brand-300"
        : "bg-white border-ink-200";
  return (
    <main className="relative min-h-screen overflow-hidden bg-cream-50">
      <div className="relative mx-auto w-full max-w-lg animate-fade-up px-4 py-5 pb-10 sm:py-8 sm:pb-12">
      <section className={`rounded-2xl border px-4 py-5 text-center shadow-soft sm:px-5 sm:py-7 ${heroTone}`} aria-label="Status do pedido">
        {order.tenant_name && (
          <p className="break-words text-xs font-extrabold uppercase tracking-[0.2em] text-ink-700">{order.tenant_name}</p>
        )}
        {order.short_code && (
          <p className="mt-2 inline-block rounded-full bg-ink-950 px-3.5 py-1.5 text-sm font-extrabold tracking-wide text-white">
            Pedido {order.short_code}
          </p>
        )}
        <div aria-live="polite">
          {order.status === "completed" && (
            <p className="mx-auto mt-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-3xl font-extrabold text-white ring-4 ring-brand-200 sm:mt-5 sm:h-20 sm:w-20 sm:text-4xl sm:ring-8" aria-hidden="true">
              ✓
            </p>
          )}
          {order.status === "cancelled" && (
            <p className="mx-auto mt-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-2xl font-bold text-red-800 ring-4 ring-red-200 sm:mt-5 sm:h-16 sm:w-16 sm:text-3xl sm:ring-8" aria-hidden="true">
              ✕
            </p>
          )}
          {!isFinal && (
            <p className="mx-auto mt-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 ring-4 ring-brand-100 sm:mt-5 sm:h-16 sm:w-16 sm:ring-8" aria-hidden="true">
              <span className="h-4 w-4 rounded-full bg-brand-700" />
            </p>
          )}
          <h1 className="mt-3 break-words text-[26px] font-extrabold leading-tight tracking-tight text-ink-950 sm:mt-4 sm:text-[32px]">{message.title}</h1>
          <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-ink-800">{message.text}</p>
        </div>
        <p className="mt-4 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-ink-300 bg-white px-4 py-2 text-base font-bold text-ink-950">
          {FULFILLMENT_LABELS[order.fulfillment]}
          {order.fulfillment === "table" && order.table_number !== null ? ` · Mesa ${order.table_number}` : ""}
        </p>
        <p className="mt-2.5 text-sm font-medium text-ink-700">
          Pedido feito em {formatDateTime(order.created_at)} · há{" "}
          {formatElapsed(elapsedMinutes(order.created_at, nowMs))}
          {!isFinal ? " · esta página atualiza sozinha" : ""}
        </p>
        {order.fulfillment === "delivery" && order.delivery_address && (
          <p className="mt-2.5 break-words text-base font-medium text-ink-800">Entrega: {order.delivery_address}</p>
        )}
        {order.status === "cancelled" && (
          <p className="mt-2.5 break-words text-base text-ink-800">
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
        <section className="mt-4 rounded-2xl border border-ink-200 bg-white px-2 py-4 shadow-soft sm:px-3 sm:py-5" aria-label="Progresso do pedido">
          <ol className="relative flex items-start justify-between" aria-label="Status do pedido">
            <span className="absolute left-[10%] right-[10%] top-5 h-1 -translate-y-1/2 rounded-full bg-ink-200" aria-hidden="true" />
            <span
              className="absolute left-[10%] top-5 h-1 -translate-y-1/2 rounded-full bg-brand-600"
              style={{ width: `${Math.max(0, Math.min(80, (stepIndex / (STATUS_FLOW.length - 1)) * 80))}%` }}
              aria-hidden="true"
            />
            {STATUS_FLOW.map((status, i) => (
              <li key={status} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-extrabold ring-4 transition-colors ${
                    i <= stepIndex
                      ? "bg-brand-600 text-white ring-brand-100"
                      : "border border-ink-300 bg-white text-ink-700 ring-white"
                  }`}
                  aria-current={i === stepIndex ? "step" : undefined}
                >
                  {i < stepIndex || order.status === "completed" ? "✓" : i + 1}
                </span>
                <span className={`break-words px-0.5 text-xs leading-tight ${i <= stepIndex ? "font-bold text-ink-950" : "font-medium text-ink-700"}`}>
                  {stepLabels[i]}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {!isFinal && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-sm text-ink-700"><span className="h-2 w-2 shrink-0 rounded-full bg-brand-700" aria-hidden="true" />Esta página atualiza sozinha. Guarde o link para acompanhar.</p>
      )}

      <section className="mt-4 rounded-2xl border border-ink-200 bg-white p-4 shadow-soft sm:p-5" aria-label="Resumo">
        <h2 className="flex flex-wrap items-center justify-between gap-2 text-lg font-extrabold tracking-tight text-ink-950">Resumo do pedido{order.short_code && <span className="text-sm font-bold text-ink-700">{order.short_code}</span>}</h2>
        <ul className="mt-3 flex flex-col gap-2 text-base text-ink-950">
          {order.items.map((item) => (
            <li key={item.id}>
              <div className="flex justify-between gap-3">
                <span className="min-w-0 break-words">
                  {item.quantity}x {item.product_name ?? "Item"}
                </span>
                <span className="shrink-0 font-bold tabular-nums">
                  {formatBRL(
                    (item.unit_price_cents + item.addons.reduce((n, a) => n + a.price_cents, 0)) * item.quantity,
                  )}
                </span>
              </div>
              {item.addons.map((a) => (
                <p key={a.id} className="break-words text-sm text-ink-700">
                  + {a.addon_name ?? "Adicional"}
                  {a.price_cents > 0 ? ` (${formatBRL(a.price_cents)})` : ""}
                </p>
              ))}
              {item.note && <p className="break-words text-sm italic text-ink-700">Obs.: {item.note}</p>}
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-ink-200 pt-3 text-base text-ink-900">
          <div className="flex justify-between gap-3 [&>dd]:shrink-0 [&>dd]:tabular-nums">
            <dt>Subtotal</dt>
            <dd>{formatBRL(order.subtotal_cents)}</dd>
          </div>
          {order.delivery_fee_cents > 0 && (
            <div className="flex justify-between gap-3 [&>dd]:shrink-0 [&>dd]:tabular-nums">
              <dt>Taxa de entrega</dt>
              <dd>{formatBRL(order.delivery_fee_cents)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 text-xl font-extrabold text-ink-950">
            <dt>Total</dt>
            <dd className="shrink-0 tabular-nums">{formatBRL(order.total_cents)}</dd>
          </div>
          {order.payment_method && (
            <p className="pt-1 text-sm text-ink-700">
              Pagamento: {PAYMENT_LABELS[order.payment_method]} — direto com o restaurante.
            </p>
          )}
        </dl>
      </section>

      {order.status === "completed" && (
        <section className="mt-4 rounded-2xl border border-amber-300 bg-white p-4 text-center shadow-soft sm:p-5" aria-label="Avaliação">
          {alreadyRated || ratingDone ? (
            <>
              <h2 className="text-lg font-extrabold tracking-tight text-ink-950">Sua avaliação</h2>
              <div className="mt-2">
                <Stars value={order.rating ?? rating} disabled />
              </div>
              <p className="mt-2 text-base text-ink-800">Obrigado por avaliar!</p>
            </>
          ) : canRateOrder(order.status, order.rating) ? (
            <>
              <h2 className="text-lg font-extrabold tracking-tight text-ink-950">Como foi seu pedido?</h2>
              <div className="mt-3">
                <Stars value={rating} onChange={setRating} disabled={ratingSending} />
              </div>
              <label className="mt-3 block text-left text-base font-semibold text-ink-950">
                Comentário (opcional)
                <input
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  maxLength={500}
                  placeholder="Conte como foi…"
                  className="kg-input mt-1 min-w-0 font-normal"
                />
              </label>
              <button
                type="button"
                onClick={doRate}
                disabled={ratingSending || rating < 1}
                className="mt-3 min-h-12 w-full rounded-full bg-brand-600 px-4 py-3 text-base font-extrabold text-white transition-colors hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
              >
                {ratingSending ? "Enviando avaliação…" : "Enviar avaliação"}
              </button>
            </>
          ) : null}
        </section>
      )}


      {canReportOrderIssue(order.status) && (
        <section
          className="mt-4 rounded-2xl border border-ink-200 bg-white p-4 shadow-soft sm:p-5"
          aria-label="Relatar problema com o pedido"
        >
          <h2 className="text-lg font-extrabold tracking-tight text-ink-950">
            Faltou algo ou houve um problema?
          </h2>
          {currentIssue && !issueEditing ? (
            <>
              <p className="mt-2 break-words text-base leading-relaxed text-ink-800" role="status">
                Relato enviado ao restaurante:{" "}
                <strong>{ORDER_ISSUE_LABELS[currentIssue.category]}</strong>
                {currentIssue.message ? ` — ${currentIssue.message}` : ""} (
                {formatDateTime(currentIssue.reported_at)}). O restaurante foi avisado.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIssueCategory(currentIssue.category);
                  setIssueMessage(currentIssue.message ?? "");
                  setIssueEditing(true);
                }}
                className="mt-3 min-h-11 rounded-full border border-ink-300 bg-white px-4 py-2.5 text-base font-bold text-ink-950"
              >
                Corrigir relato
              </button>
            </>
          ) : (
            <>
              <p className="mt-1.5 text-base leading-relaxed text-ink-800">
                Conte para o restaurante — ele recebe o aviso na hora, durante o pedido ou
                depois da entrega.
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de problema">
                {ORDER_ISSUE_CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    role="radio"
                    aria-checked={issueCategory === category}
                    onClick={() => setIssueCategory(category)}
                    className={`min-h-11 rounded-full border px-4 py-2.5 text-base font-bold transition-colors ${
                      issueCategory === category
                        ? "border-brand-700 bg-brand-600 text-white"
                        : "border-ink-300 bg-white text-ink-950"
                    }`}
                  >
                    {ORDER_ISSUE_LABELS[category]}
                  </button>
                ))}
              </div>
              <label className="mt-3 block text-base font-semibold text-ink-950">
                Detalhes {issueCategory === "other" ? "(conte o que houve)" : "(opcional)"}
                <textarea
                  value={issueMessage}
                  onChange={(e) => setIssueMessage(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="Ex.: veio faltando a batata frita…"
                  className="kg-input mt-1 min-w-0 font-normal"
                />
              </label>
              <button
                type="button"
                onClick={doReportIssue}
                disabled={issueSending || !issueCategory}
                className="mt-3 min-h-12 w-full rounded-full bg-brand-600 px-4 py-3 text-base font-extrabold text-white transition-colors hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
              >
                {issueSending
                  ? "Enviando relato…"
                  : issueCategory
                    ? "Enviar para o restaurante"
                    : "Escolha o que aconteceu"}
              </button>
              {issueEditing && (
                <button
                  type="button"
                  onClick={() => setIssueEditing(false)}
                  disabled={issueSending}
                  className="mt-2 min-h-11 w-full rounded-full px-4 py-2.5 text-base font-semibold text-ink-800 underline underline-offset-2"
                >
                  Manter relato anterior
                </button>
              )}
            </>
          )}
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
            className="min-h-14 w-full rounded-full bg-brand-600 px-4 py-3.5 text-base font-extrabold text-white shadow-soft transition-colors hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
          >
            {reordering ? "Montando seu carrinho…" : "Pedir de novo"}
          </button>
        )}
        <a
          href={menuHref}
          className="flex min-h-12 w-full items-center justify-center rounded-full border border-ink-300 bg-white px-4 py-3.5 text-center text-base font-bold text-ink-950 transition-transform active:scale-[0.99]"
        >
          Voltar ao cardápio
        </a>
        {canCustomerCancel(order.status) && (
          <button
            type="button"
            onClick={() => setConfirmCancel(true)}
            className="min-h-11 w-full rounded-full px-4 py-2.5 text-base font-semibold text-red-800 underline underline-offset-2"
          >
            Cancelar pedido
          </button>
        )}
        {(order.status === "accepted" || order.status === "preparing" || order.status === "ready") && (
          <p className="text-center text-sm text-ink-700">
            O restaurante já aceitou seu pedido. Para cancelar agora, fale direto com o restaurante.
          </p>
        )}
      </div>

      {error && !isFinal && <p className="mt-3 text-center text-base font-semibold text-amber-900" role="status">{error}</p>}

      {confirmCancel && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink-950/70 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-title"
        >
          <div className="max-h-[92dvh] w-full max-w-md animate-fade-up overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 text-ink-950 shadow-soft sm:rounded-3xl">
            <h2 id="cancel-title" className="kg-section-title">
              Cancelar este pedido?
            </h2>
            <p className="mt-2 text-base leading-relaxed text-ink-800">
              O restaurante ainda não aceitou, então o cancelamento é imediato e sem custo. Depois
              de cancelado, não dá para desfazer — seria preciso fazer um novo pedido.
            </p>
            <label className="mt-4 block text-base font-semibold text-ink-950">
              Motivo (opcional)
              <input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                maxLength={200}
                placeholder="Ex.: pedi errado, mudei de ideia…"
                className="kg-input mt-1 min-w-0 font-normal"
              />
            </label>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                ref={cancelConfirmRef}
                onClick={doCancel}
                disabled={cancelling}
                className="min-h-12 w-full rounded-full bg-red-700 px-4 py-3 text-base font-extrabold text-white transition-colors hover:bg-red-800 active:scale-[0.99] disabled:opacity-60"
              >
                {cancelling ? "Cancelando…" : "Sim, cancelar pedido"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                disabled={cancelling}
                className="min-h-12 w-full rounded-full border border-ink-300 bg-white px-4 py-3 text-base font-bold text-ink-950"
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
