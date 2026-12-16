"use client";

/**
 * Cupom térmico do pedido (58mm ou 80mm).
 *
 * O cupom vive num portal direto no <body> (só enquanto a folha está
 * aberta) e o CSS de impressão — embutido aqui, sem tocar em
 * globals.css — esconde tudo do body exceto o cupom: sai só o papel,
 * preto no branco, fonte mono. Na tela o cupom fica oculto.
 *
 * Imprime na impressora instalada no aparelho: Bluetooth, USB ou
 * rede dependem dela e do sistema — o navegador só entrega a página.
 * Telefone do cliente nunca entra no cupom (ver receipt.ts).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatBRL, formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { OrderListItem } from "@/modules/orders/list-view";
import {
  RECEIPT_WIDTHS_MM,
  receiptChannelLabel,
  receiptItemLineTotalCents,
  receiptPaymentLabel,
  receiptWidthMm,
  type ReceiptWidthMm,
} from "@/modules/orders/receipt";

export function ReceiptPrint({
  storeName,
  order,
}: {
  storeName: string;
  order: OrderListItem;
}) {
  const [open, setOpen] = useState(false);
  const [widthMm, setWidthMm] = useState<ReceiptWidthMm>(80);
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

  const width = receiptWidthMm(widthMm);
  const printCss = `
    .kg-receipt-root { display: none; }
    @media print {
      @page { size: ${width}mm auto; margin: 0; }
      body > *:not(.kg-receipt-root) { display: none !important; }
      .kg-receipt-root {
        display: block !important;
        width: ${width}mm;
        padding: 3mm;
        background: #fff;
        color: #000;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: ${width === 58 ? "11px" : "12.5px"};
        line-height: 1.45;
      }
      .kg-receipt-root * { color: #000 !important; background: transparent !important; }
    }
  `;

  const receipt = (
    <div className="kg-receipt-root" aria-hidden="true">
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: "1.25em", fontWeight: 800, wordBreak: "break-word" }}>{storeName}</div>
        <div style={{ fontWeight: 700 }}>
          {order.short_code ?? "Pedido"} · {receiptChannelLabel(order)}
        </div>
        <div>{formatDateTime(order.created_at)}</div>
        {order.customer_name && <div style={{ wordBreak: "break-word" }}>Cliente: {order.customer_name}</div>}
      </div>
      <div style={{ borderTop: "1px dashed #000", margin: "2mm 0" }} />
      {order.items.map((item) => (
        <div key={item.id} style={{ marginBottom: "1.5mm" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "3mm" }}>
            <span style={{ wordBreak: "break-word" }}>
              {item.quantity}x {item.product_name ?? "Item"}
            </span>
            <span style={{ whiteSpace: "nowrap" }}>{formatBRL(receiptItemLineTotalCents(item))}</span>
          </div>
          {item.addons.map((addon) => (
            <div key={addon.id} style={{ paddingLeft: "4mm", wordBreak: "break-word" }}>
              + {addon.addon_name ?? "Adicional"}
              {addon.price_cents > 0 ? ` (${formatBRL(addon.price_cents)})` : ""}
            </div>
          ))}
          {item.note && (
            <div style={{ paddingLeft: "4mm", fontStyle: "italic", wordBreak: "break-word" }}>
              Obs.: {item.note}
            </div>
          )}
        </div>
      ))}
      {order.notes && (
        <div style={{ fontStyle: "italic", wordBreak: "break-word" }}>Obs. do pedido: {order.notes}</div>
      )}
      <div style={{ borderTop: "1px dashed #000", margin: "2mm 0" }} />
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Subtotal</span>
        <span>{formatBRL(order.subtotal_cents)}</span>
      </div>
      {order.delivery_fee_cents > 0 && (
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Taxa de entrega</span>
          <span>{formatBRL(order.delivery_fee_cents)}</span>
        </div>
      )}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: "1.3em",
          fontWeight: 800,
        }}
      >
        <span>TOTAL</span>
        <span>{formatBRL(order.total_cents)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Pagamento</span>
        <span>{receiptPaymentLabel(order.payment_method)}</span>
      </div>
      <div style={{ borderTop: "1px dashed #000", margin: "2mm 0" }} />
      <div style={{ textAlign: "center" }}>Obrigado pela preferência!</div>
    </div>
  );

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="min-h-12 min-w-0 flex-1 basis-40 whitespace-normal break-words px-4 text-base"
        onClick={() => setOpen(true)}
      >
        Imprimir cupom
      </Button>
      {open && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink-950/70 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`receipt-sheet-${order.id}`}
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[92dvh] w-full min-w-0 max-w-md animate-fade-up overflow-y-auto overscroll-contain rounded-t-3xl bg-[var(--kg-surface)] p-5 text-[var(--kg-text)] shadow-soft sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <h2 id={`receipt-sheet-${order.id}`} className="kg-section-title min-w-0 break-words">
                Imprimir cupom{order.short_code ? ` · ${order.short_code}` : ""}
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
            <p className="mt-3 break-words text-base font-bold text-[var(--kg-text)]">
              Largura do papel
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Largura do papel">
              {RECEIPT_WIDTHS_MM.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={width === option}
                  onClick={() => setWidthMm(option)}
                  className={`min-h-12 min-w-0 break-words rounded-full border px-4 py-3 text-base font-extrabold ${
                    width === option
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)]"
                  }`}
                >
                  {option}mm
                </button>
              ))}
            </div>
            <Button
              type="button"
              className="mt-4 min-h-14 w-full whitespace-normal break-words px-4 text-lg"
              onClick={() => window.print()}
            >
              Imprimir
            </Button>
            <p className="mt-3 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
              Sai na impressora instalada neste aparelho. Bluetooth, USB ou rede dependem da
              impressora e do sistema — escolha a largura do papel dela (58mm portátil, 80mm
              balcão).
            </p>
          </div>
        </div>
      )}
      {open && typeof document !== "undefined" && createPortal(
        <>
          <style>{printCss}</style>
          {receipt}
        </>,
        document.body,
      )}
    </>
  );
}
