"use client";

/**
 * Ações rápidas de Pedidos Ativos — links REAIS, nome honesto.
 * Não existe pedido manual no sistema, então nada de "+ Novo"
 * fingindo criar pedido: aqui só atalhos que funcionam de verdade
 * (compartilhar o cardápio, QR Codes das mesas, tela da cozinha),
 * cada um só para os papéis com acesso (quickActionAccess).
 */
import { useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function QuickActions({
  menuPath,
  showQr,
  showKitchen,
}: {
  /** Caminho público do cardápio: /menu/<slug>. */
  menuPath: string;
  showQr: boolean;
  showKitchen: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  async function shareMenu() {
    const url = `${window.location.origin}${menuPath}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Cardápio", url });
        return;
      }
      throw new Error("sem compartilhamento nativo");
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        /* sem clipboard: o link "Abrir cardápio" continua ali */
      }
    }
  }

  const linkClass =
    "flex min-h-14 w-full items-center justify-center break-words rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-3 text-center text-lg font-bold text-[var(--kg-text)]";

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="min-h-12 shrink-0 whitespace-normal break-words px-5 text-base"
        onClick={() => {
          setCopied(false);
          setOpen(true);
        }}
      >
        Ações rápidas
      </Button>
      {open && (
        <Dialog
          onClose={() => setOpen(false)}
          labelledBy="quick-actions-title"
          initialFocusRef={closeRef}
        >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <h2 id="quick-actions-title" className="kg-section-title min-w-0 break-words">
                Ações rápidas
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
            <div className="mt-4 flex flex-col gap-2.5">
              <button type="button" onClick={shareMenu} className={linkClass}>
                {copied ? "Link do cardápio copiado" : "Compartilhar cardápio"}
              </button>
              <a href={menuPath} target="_blank" rel="noreferrer" className={linkClass}>
                Abrir cardápio
              </a>
              {showQr && (
                <Link href="/manager/qr" className={linkClass}>
                  QR Codes das mesas
                </Link>
              )}
              {showKitchen && (
                <Link href="/manager/kitchen" className={linkClass}>
                  Ir para a Cozinha
                </Link>
              )}
            </div>
            <p className="mt-3 break-words text-sm leading-relaxed text-[var(--kg-muted)]">
              Pedido novo entra pelo cardápio: compartilhe o link ou mostre o QR Code da mesa para o
              cliente pedir.
            </p>
        </Dialog>
      )}
    </>
  );
}
