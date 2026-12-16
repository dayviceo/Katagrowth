"use client";

/**
 * FOOD MANAGER - cancelar pedido com confirmação de verdade (modal).
 * UX 2026-12-15: nada de checkbox "confirmo" ao lado do botão; clicar
 * em Cancelar abre o modal "Tem certeza?" com motivo opcional, igual
 * ao lado do cliente. Avançar status continua direto, sem modal.
 */
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { updateOrderStatusAction } from "@/app/(manager)/manager/orders/actions";

export function ManagerCancelOrder({
  orderId,
  shortCode,
}: {
  orderId: string;
  shortCode: string | null;
}) {
  const [open, setOpen] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) confirmRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <Button type="button" variant="secondary" className="min-h-12 min-w-0 flex-1 basis-32 whitespace-normal break-words px-4 text-base text-[var(--kg-status-late-fg)]" onClick={() => setOpen(true)}>
        Cancelar
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink-950/70 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`cancel-order-${orderId}`}
        >
          <div className="max-h-[92dvh] w-full min-w-0 max-w-md animate-fade-up overflow-y-auto overscroll-contain rounded-t-3xl bg-[var(--kg-surface)] p-5 text-[var(--kg-text)] shadow-soft sm:rounded-3xl">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--kg-status-late-bg)] text-xl font-extrabold text-[var(--kg-status-late-fg)]" aria-hidden="true">
              !
            </span>
            <h2 id={`cancel-order-${orderId}`} className="kg-section-title mt-3 break-words">
              Cancelar o pedido {shortCode ?? ""}?
            </h2>
            <p className="mt-2 break-words text-base leading-relaxed text-[var(--kg-text)]">
              O cliente verá o pedido como cancelado na tela de acompanhamento. Essa ação não pode
              ser desfeita.
            </p>
            <form action={updateOrderStatusAction} className="mt-4">
              <input type="hidden" name="order_id" value={orderId} />
              <input type="hidden" name="to_status" value="cancelled" />
              <label className="block text-base font-semibold text-[var(--kg-text)]">
                Motivo (opcional, o cliente vê)
                <input
                  name="cancel_reason"
                  maxLength={200}
                  placeholder="Ex.: item acabou, cozinha fechando…"
                  className="kg-input mt-1 font-normal"
                />
              </label>
              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="submit"
                  ref={confirmRef}
                  className="min-h-12 w-full whitespace-normal break-words rounded-full bg-red-700 px-4 py-3 text-base font-extrabold text-white transition-colors hover:bg-red-800 active:scale-[0.99]"
                >
                  Sim, cancelar pedido
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-12 w-full whitespace-normal break-words rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-3 text-base font-bold text-[var(--kg-text)]"
                >
                  Não, manter pedido
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
