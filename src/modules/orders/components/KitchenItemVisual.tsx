"use client";

/**
 * Cozinha com foto + Modo Montagem (Referências Visuais Etapa 3).
 *
 * Miniatura leve da foto real do produto ao lado do item; toque abre
 * a ficha estilo infográfico (foto grande, ingredientes/descrição,
 * montagem numerada cadastrada na Etapa 2) com os adicionais
 * escolhidos NESTE pedido e a observação do cliente em destaque.
 * Sem foto: placeholder digno (inicial), nunca foto falsa. Sem
 * montagem cadastrada: estado honesto, sem inventar receita.
 * Fechar volta para o mesmo ponto do painel (diálogo sobre a tela,
 * sem navegação — a posição de rolagem não se perde).
 */
import { useId, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ProductPhotoPlaceholder } from "@/modules/catalog/components/ProductPhotoPlaceholder";
import type { KitchenProductVisual } from "@/modules/orders/kitchen-visual";

export interface KitchenItemVisualProps {
  productName: string;
  quantity: number;
  addons: string[];
  itemNote: string | null;
  orderNote: string | null;
  visual: KitchenProductVisual;
}

export function KitchenItemVisual({
  productName,
  quantity,
  addons,
  itemNote,
  orderNote,
  visual,
}: KitchenItemVisualProps) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const hasSteps = visual.steps.length > 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Ver montagem de ${productName}`}
        className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl ring-1 transition-transform active:scale-95 lg:h-16 lg:w-16"
        style={{ ["--tw-ring-color" as string]: "var(--kg-border)" }}
      >
        {visual.photoUrl ? (
          // Foto real do produto, miniatura contida e preguiçosa:
          // não atrasa a operação nem pesa na TV/celular.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={visual.photoUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <ProductPhotoPlaceholder
            name={productName}
            className="h-full w-full"
            initialClassName="h-9 w-9 text-lg lg:h-10 lg:w-10"
          />
        )}
        {hasSteps && (
          <span
            aria-hidden="true"
            className="kg-status-ready absolute bottom-1 right-1 rounded-full px-1.5 py-0.5 text-xs font-extrabold leading-none"
          >
            {visual.steps.length} etapas
          </span>
        )}
      </button>

      {open && (
        <Dialog
          onClose={() => setOpen(false)}
          labelledBy={titleId}
          initialFocusRef={closeRef}
          panelClassName="max-h-[92dvh] w-full min-w-0 max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl bg-[var(--kg-surface)] p-5 text-[var(--kg-text)] shadow-[var(--kg-shadow-lg)] sm:rounded-3xl"
        >
          <div className="flex min-w-0 items-start justify-between gap-3">
            <h3 id={titleId} className="min-w-0 break-words text-2xl font-extrabold leading-tight">
              {quantity}x {productName}
            </h3>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setOpen(false)}
              className="kg-btn-secondary min-h-11 shrink-0 rounded-full px-4 py-2 text-base font-bold"
            >
              Fechar
            </button>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl">
            {visual.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={visual.photoUrl}
                alt={`Foto de ${productName}`}
                className="max-h-64 w-full object-cover"
              />
            ) : (
              <ProductPhotoPlaceholder name={productName} className="h-40" />
            )}
          </div>
          {!visual.photoUrl && (
            <p className="mt-2 text-sm font-medium" style={{ color: "var(--kg-muted)" }}>
              Sem foto cadastrada deste prato — cadastre no Cardápio para a cozinha conferir o padrão.
            </p>
          )}

          {addons.length > 0 && (
            <div className="kg-status-new mt-4 rounded-2xl px-4 py-3" role="note" aria-label="Adicionais escolhidos neste pedido">
              <p className="text-base font-extrabold uppercase tracking-wide">Neste pedido, incluir:</p>
              <ul className="mt-1.5 flex flex-col gap-1 text-xl font-extrabold leading-snug">
                {addons.map((addon, index) => (
                  <li key={`${addon}-${index}`} className="break-words">+ {addon}</li>
                ))}
              </ul>
            </div>
          )}

          {(itemNote || orderNote) && (
            <div className="kg-alert-warn mt-4 rounded-2xl px-4 py-3 text-lg font-bold leading-snug">
              {itemNote && <p className="break-words">Obs. do item: {itemNote}</p>}
              {orderNote && <p className="break-words">Obs. do pedido: {orderNote}</p>}
            </div>
          )}

          {visual.description && (
            <div className="mt-5">
              <h4 className="text-base font-extrabold uppercase tracking-wide" style={{ color: "var(--kg-muted)" }}>
                Ingredientes / descrição
              </h4>
              <p className="mt-1.5 break-words text-lg leading-snug">{visual.description}</p>
            </div>
          )}

          <div className="mt-5">
            <h4 className="text-base font-extrabold uppercase tracking-wide" style={{ color: "var(--kg-muted)" }}>
              Montagem
            </h4>
            {hasSteps ? (
              <ol className="mt-2.5 flex flex-col gap-3">
                {visual.steps.map((step, index) => (
                  <li key={`${step.title}-${index}`} className="flex min-w-0 gap-3">
                    <span
                      aria-hidden="true"
                      className="kg-active flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg font-extrabold tabular-nums"
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block break-words text-xl font-extrabold leading-snug">{step.title}</span>
                      {step.instruction && (
                        <span className="block break-words text-lg leading-snug" style={{ color: "var(--kg-muted)" }}>
                          {step.instruction}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p
                className="mt-2 rounded-2xl border border-dashed px-4 py-3 text-lg font-medium leading-snug"
                style={{ borderColor: "var(--kg-border-strong)", color: "var(--kg-muted)" }}
              >
                Montagem ainda não cadastrada para este prato. Cadastre as etapas no
                Cardápio → editar produto para a ficha aparecer aqui.
              </p>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
