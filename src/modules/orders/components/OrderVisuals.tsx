"use client";

/**
 * Referências Visuais Etapa 4 — peças visuais compartilhadas.
 *
 * PlacePhoto: miniatura leve do local DIRETO no card (garçom reconhece
 * a mesa sem abrir nada); toque amplia na casca única de diálogo.
 * ItemCheckList: conferência item a item (foto, quantidade, adicionais
 * em selo, observação destacada) para balcão/garçom.
 * ItemThumbStrip: faixa compacta de miniaturas para balcão/alerta.
 *
 * Sem foto: placeholder digno com ícone/inicial — nunca foto falsa,
 * nunca botão morto. Tokens --kg-* (claro/escuro AA), texto >= 12px,
 * min-w-0/break-words em tudo para não estourar o card no celular.
 */
import { useId, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import type { VisualCheckItem } from "@/modules/orders/order-visual";

function PlaceIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  );
}

/** Placeholder de item sem foto: inicial do nome, decorativo. */
function ItemPlaceholder({ name }: { name: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      aria-hidden="true"
      className="flex h-full w-full items-center justify-center text-xl font-extrabold"
      style={{ background: "var(--kg-surface-2)", color: "var(--kg-muted)" }}
    >
      {initial}
    </span>
  );
}

export function PlacePhoto({
  photoUrl,
  title,
  subtitle,
}: {
  photoUrl: string | null;
  title: string;
  subtitle?: string | null;
}) {
  const [open, setOpen] = useState(false);
  // Foto que falhou ao carregar cai para o placeholder honesto em vez
  // de mostrar imagem quebrada; trocar a URL tenta de novo.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const showPhoto = Boolean(photoUrl) && failedUrl !== photoUrl;

  return (
    <>
      <div className="flex min-w-0 items-center gap-3">
        {showPhoto ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-label={`Ampliar foto do local: ${title}`}
            className="h-16 w-20 shrink-0 overflow-hidden rounded-2xl ring-1 transition-transform active:scale-95"
            style={{ ["--tw-ring-color" as string]: "var(--kg-border)" }}
          >
            {/* Miniatura leve e preguiçosa, direto no card. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl ?? undefined}
              alt=""
              loading="lazy"
              onError={() => setFailedUrl(photoUrl)}
              className="h-full w-full object-cover"
            />
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="flex h-16 w-20 shrink-0 items-center justify-center rounded-2xl ring-1"
            style={{
              background: "var(--kg-surface-2)",
              color: "var(--kg-muted)",
              ["--tw-ring-color" as string]: "var(--kg-border)",
            }}
          >
            <PlaceIcon />
          </span>
        )}
        <span className="min-w-0">
          <span
            className="block break-words text-base font-extrabold leading-snug"
            style={{ color: "var(--kg-text)" }}
          >
            {title}
          </span>
          {subtitle?.trim() && (
            <span
              className="block break-words text-sm font-medium leading-snug"
              style={{ color: "var(--kg-muted)" }}
            >
              {subtitle}
            </span>
          )}
          <span
            className="block text-xs font-semibold leading-snug"
            style={{ color: "var(--kg-muted)" }}
          >
            {showPhoto ? "Toque na foto para ampliar" : "Sem foto do local"}
          </span>
        </span>
      </div>

      {open && showPhoto && (
        <Dialog
          onClose={() => setOpen(false)}
          labelledBy={titleId}
          layer="sheet"
          initialFocusRef={closeRef}
          panelClassName="max-h-[92dvh] w-full min-w-0 max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl bg-[var(--kg-surface)] p-5 text-[var(--kg-text)] shadow-[var(--kg-shadow-lg)] sm:rounded-3xl"
        >
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <h3
                id={titleId}
                className="break-words text-xl font-extrabold leading-tight"
              >
                {title}
              </h3>
              {subtitle?.trim() && (
                <p
                  className="mt-0.5 break-words text-sm font-medium leading-snug"
                  style={{ color: "var(--kg-muted)" }}
                >
                  {subtitle}
                </p>
              )}
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setOpen(false)}
              className="kg-btn-secondary min-h-11 shrink-0 rounded-full px-4 py-2 text-base font-bold"
            >
              Fechar
            </button>
          </div>
          <div
            className="mt-4 overflow-hidden rounded-2xl"
            style={{ background: "var(--kg-surface-2)" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl ?? undefined}
              alt={`Foto do local: ${title}`}
              onError={() => {
                setFailedUrl(photoUrl);
                setOpen(false);
              }}
              className="max-h-[70dvh] w-full object-contain"
            />
          </div>
        </Dialog>
      )}
    </>
  );
}

export function ItemCheckList({ items }: { items: VisualCheckItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex min-w-0 flex-col gap-3">
      {items.map((item) => (
        <li key={item.id} className="flex min-w-0 items-start gap-3">
          <span
            className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl ring-1 sm:h-14 sm:w-14"
            style={{ ["--tw-ring-color" as string]: "var(--kg-border)" }}
          >
            {item.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.photoUrl}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ) : (
              <ItemPlaceholder name={item.name} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className="block break-words text-base font-extrabold leading-snug"
              style={{ color: "var(--kg-text)" }}
            >
              {item.quantity}x {item.name}
            </span>
            {item.addons.length > 0 && (
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {item.addons.map((addon, index) => (
                  <span
                    key={`${addon}-${index}`}
                    className="kg-status-new max-w-full break-words rounded-full px-2.5 py-1 text-sm font-extrabold leading-snug"
                  >
                    + {addon}
                  </span>
                ))}
              </span>
            )}
            {item.note && (
              <span
                className="mt-1.5 block break-words rounded-xl px-3 py-2 text-sm font-bold leading-snug"
                style={{
                  background: "var(--kg-status-new-bg)",
                  color: "var(--kg-status-new-fg)",
                  border: "1px solid var(--kg-status-new-dot)",
                }}
              >
                Obs.: {item.note}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ItemThumbStrip({ items }: { items: VisualCheckItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex min-w-0 flex-wrap gap-2">
      {items.map((item) => (
        <li
          key={item.id}
          title={`${item.quantity}x ${item.name}`}
          className="relative h-12 w-12 shrink-0 overflow-hidden rounded-2xl ring-1"
          style={{ ["--tw-ring-color" as string]: "var(--kg-border)" }}
        >
          {item.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.photoUrl}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <ItemPlaceholder name={item.name} />
          )}
          <span className="sr-only">
            {item.quantity}x {item.name}
          </span>
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 rounded-tl-lg px-1.5 py-0.5 text-xs font-extrabold leading-none"
            style={{
              background: "var(--kg-active-bg)",
              color: "var(--kg-active-fg)",
            }}
          >
            {item.quantity}x
          </span>
        </li>
      ))}
    </ul>
  );
}
