"use client";

/**
 * Pagamento em um toque: botão no card abre a folha com o total da
 * conta e as formas de pagamento; tocar numa forma registra na hora
 * (form server action registerPaymentAction). Só registra como o
 * cliente pagou — não cobra online e não aplica desconto (não existe
 * regra de desconto no sistema). Quem vê/executa: dono, gerente e
 * atendente (canRegisterPayment, travado também no servidor).
 */
import { useEffect, useRef, useState } from "react";
import { formatBRL } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { registerPaymentAction } from "@/app/(manager)/manager/orders/actions";
import { EXACT_PAYMENT_LABELS, EXACT_PAYMENT_METHODS } from "@/modules/orders/payment";

export function PaymentSheet({
  orderId,
  shortCode,
  totalCents,
  currentPaymentLabel,
}: {
  orderId: string;
  shortCode: string | null;
  totalCents: number;
  /** Forma já registrada (rótulo), para trocar sem adivinhar. */
  currentPaymentLabel: string | null;
}) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) closeRef.current?.focus();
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
      <Button
        type="button"
        variant="secondary"
        className="min-h-12 min-w-0 flex-1 basis-40 whitespace-normal break-words px-4 text-base"
        onClick={() => setOpen(true)}
      >
        Registrar pagamento
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink-950/70 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`payment-sheet-${orderId}`}
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[92dvh] w-full min-w-0 max-w-md animate-fade-up overflow-y-auto overscroll-contain rounded-t-3xl bg-[var(--kg-surface)] p-5 text-[var(--kg-text)] shadow-soft sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <h2 id={`payment-sheet-${orderId}`} className="kg-section-title min-w-0 break-words">
                Registrar pagamento{shortCode ? ` · ${shortCode}` : ""}
              </h2>
              <button
                type="button"
                ref={closeRef}
                aria-label="Fechar"
                onClick={() => setOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] text-lg font-extrabold text-[var(--kg-text)]"
              >
                ×
              </button>
            </div>
            <p className="mt-3 break-words text-base text-[var(--kg-muted)]">Total da conta</p>
            <p className="break-words text-4xl font-extrabold tabular-nums tracking-tight text-[var(--kg-text)]">
              {formatBRL(totalCents)}
            </p>
            {currentPaymentLabel && (
              <p className="mt-2 break-words text-base text-[var(--kg-muted)]">
                Já registrado: <strong className="text-[var(--kg-text)]">{currentPaymentLabel}</strong>.
                Toque em outra forma para corrigir.
              </p>
            )}
            <p className="mt-2 break-words text-base leading-relaxed text-[var(--kg-muted)]">
              Toque em como o cliente pagou. Isso só registra o pagamento — a cobrança é direta com
              o cliente, sem pagamento online.
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              {EXACT_PAYMENT_METHODS.map((method) => (
                <form key={method} action={registerPaymentAction}>
                  <input type="hidden" name="order_id" value={orderId} />
                  <input type="hidden" name="method_exact" value={method} />
                  <Button
                    type="submit"
                    variant="secondary"
                    className="min-h-14 w-full whitespace-normal break-words px-4 text-lg"
                  >
                    {EXACT_PAYMENT_LABELS[method]}
                  </Button>
                </form>
              ))}
            </div>
            <p className="mt-3 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
              Crédito e débito ficam registrados como cartão no pedido, com a forma exata guardada
              no histórico. &ldquo;Outros&rdquo; fica registrado no histórico do pedido.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
