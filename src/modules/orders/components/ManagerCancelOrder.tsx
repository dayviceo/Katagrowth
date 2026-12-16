"use client";

/**
 * FOOD MANAGER - cancelar pedido com confirmacao de verdade (modal).
 * UX 2026-12-15: nada de checkbox "confirmo" ao lado do botao; clicar
 * em Cancelar abre o modal "Tem certeza?" com motivo opcional, igual
 * ao lado do cliente. Avancar status continua direto, sem modal.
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
      <Button type="button" variant="secondary" className="text-red-700" onClick={() => setOpen(true)}>
        Cancelar
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink-950/60 backdrop-blur-[2px] sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`cancel-order-${orderId}`}
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 text-ink-950 sm:rounded-3xl">
            <h2 id={`cancel-order-${orderId}`} className="kg-section-title">
              Cancelar o pedido {shortCode ?? ""}?
            </h2>
            <p className="mt-2 text-sm text-ink-600">
              O cliente vera o pedido como cancelado na tela de acompanhamento. Essa acao nao pode
              ser desfeita.
            </p>
            <form action={updateOrderStatusAction} className="mt-4">
              <input type="hidden" name="order_id" value={orderId} />
              <input type="hidden" name="to_status" value="cancelled" />
              <label className="block text-sm font-semibold">
                Motivo (opcional, o cliente ve)
                <input
                  name="cancel_reason"
                  maxLength={200}
                  placeholder="Ex.: item acabou, cozinha fechando..."
                  className="kg-input mt-1 font-normal"
                />
              </label>
              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="submit"
                  ref={confirmRef}
                  className="w-full rounded-full bg-red-600 px-4 py-3 font-semibold text-white"
                >
                  Sim, cancelar pedido
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full rounded-full border border-ink-200 px-4 py-3 font-semibold"
                >
                  Nao, manter pedido
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
