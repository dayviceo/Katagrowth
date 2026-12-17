"use client";

/**
 * Alerta anti-distracao (garçom/entregador): atribuição aguardando
 * aceite domina a tela — overlay em tela cheia, som repetido e
 * vibracao até ACEITAR (indo levar/ocupado) ou RECUSAR (volta para a
 * fila e vai ao próximo). Contagem regressiva do tempo limite do dono.
 * Wake Lock + tela cheia enquanto disponível, quando o navegador
 * permite. Limite honesto: site não bloqueia outros aplicativos nem
 * fura ligacao — isso exigiria app nativo; com o KataGrowth aberto ou
 * instalado como PWA, o alerta domina esta tela.
 */
import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import type { VisualCheckItem } from "@/modules/orders/order-visual";
import { ItemThumbStrip } from "@/modules/orders/components/OrderVisuals";
import { soundEnabled } from "@/lib/sound";

export interface AlertOrder {
  id: string;
  destination: string;
  summary: string;
  deadlineAt: string | null;
  /** Foto real da mesa/área (garçom); null/ausente = sem foto, sem inventar. */
  placePhotoUrl?: string | null;
  /** Área + mesa em texto (ex.: "Salão · Mesa 3"), quando houver. */
  placeLabel?: string | null;
  /** Itens resumidos com miniaturas para conferência rápida. */
  items?: VisualCheckItem[];
}

function beep(ctx: AudioContext) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 880;
  gain.gain.value = 0.15;
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.35);
}

export function AssignmentAlert({
  order,
  acceptLabel,
  acceptAction,
  declineAction,
}: {
  order: AlertOrder;
  acceptLabel: string;
  acceptAction: (formData: FormData) => Promise<void>;
  declineAction: (formData: FormData) => Promise<void>;
}) {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const tick = () => {
      if (order.deadlineAt) {
        setSecondsLeft(Math.max(0, Math.ceil((Date.parse(order.deadlineAt) - Date.now()) / 1000)));
      }
    };
    tick();
    const countdown = window.setInterval(tick, 500);

    // Som repetido + vibracao até aceitar/recusar (ou vencer).
    const alert = () => {
      if (!soundEnabled()) { if ("vibrate" in navigator) navigator.vibrate([300, 120, 300, 120, 500]); return; }
      try {
        audioRef.current ??= new AudioContext();
        if (audioRef.current.state === "suspended") void audioRef.current.resume();
        beep(audioRef.current);
      } catch {
        /* navegador bloqueou audio sem interacao: vibracao/visual seguem */
      }
      if ("vibrate" in navigator) navigator.vibrate([300, 120, 300, 120, 500]);
    };
    alert();
    const repeat = window.setInterval(alert, 2500);

    // Tela acordada enquanto o alerta esta aberto.
    let wakeLock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    nav.wakeLock
      ?.request("screen")
      .then((lock) => {
        wakeLock = lock;
      })
      .catch(() => null);

    return () => {
      window.clearInterval(countdown);
      window.clearInterval(repeat);
      if ("vibrate" in navigator) navigator.vibrate(0);
      void wakeLock?.release().catch(() => null);
    };
  }, [order.id, order.deadlineAt]);

  // Casca única de diálogo, camada anti-distração (z-[90], a mais
  // alta): foco preso e movido para o painel (nenhum botão nasce
  // armado), sem fechar por fundo/Escape — sair é aceitar/recusar.
  return (
    <Dialog
      role="alertdialog"
      layer="antidistraction"
      label={`Novo pedido atribuído: ${order.destination}`}
      overlayClassName="overflow-y-auto bg-red-800 text-white"
      panelClassName="flex min-h-full flex-col items-center justify-center gap-5 p-4 text-center sm:p-6"
    >
      <p className="animate-alert-pulse max-w-full break-words text-base font-extrabold uppercase tracking-[0.14em]">Novo pedido para você</p>
      <p className="max-w-full break-words text-3xl font-black leading-tight sm:text-5xl">{order.destination}</p>
      {/* Foto da mesa/área direto no alerta (garçom): borda branca e
          legenda branca sobre o vermelho; altura contida para os
          botões de aceitar/recusar seguirem alcançáveis. Sem foto,
          só o rótulo do local — nunca foto falsa. */}
      {order.placePhotoUrl ? (
        <figure className="w-full min-w-0 max-w-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={order.placePhotoUrl}
            alt={order.placeLabel ? `Foto de ${order.placeLabel}` : "Foto da mesa"}
            className="h-40 w-full rounded-3xl border-2 border-white object-cover sm:h-48"
          />
          {order.placeLabel && (
            <figcaption className="mt-2 break-words text-xl font-extrabold leading-snug text-white">
              {order.placeLabel}
            </figcaption>
          )}
        </figure>
      ) : (
        order.placeLabel && (
          <p className="max-w-full break-words rounded-full border-2 border-white px-4 py-2 text-lg font-extrabold leading-snug text-white">
            {order.placeLabel}
          </p>
        )
      )}
      <p className="w-full min-w-0 max-w-md break-words text-lg leading-relaxed">{order.summary}</p>
      {/* Miniaturas de conferência sobre superfície clara: os tokens
          de texto do componente foram feitos para fundo claro/escuro
          do tema, não para o vermelho do alerta — o cartão garante
          contraste nos dois temas. */}
      {order.items && order.items.length > 0 && (
        <div className="w-full min-w-0 max-w-md rounded-3xl border-2 border-white bg-[var(--kg-surface)] p-3 text-left text-[var(--kg-text)]">
          <ItemThumbStrip items={order.items} />
        </div>
      )}
      {secondsLeft !== null && (
        <p className="max-w-full break-words rounded-full bg-[var(--kg-surface)] px-5 py-2 text-center text-lg font-extrabold text-[var(--kg-status-late-fg)]">
          Aceite em {secondsLeft}s ou o pedido vai para outro colega
        </p>
      )}
      <div className="flex w-full min-w-0 max-w-md flex-col gap-3">
        <form action={acceptAction}>
          <input type="hidden" name="order_id" value={order.id} />
          <button
            type="submit"
            className="min-h-[72px] w-full whitespace-normal break-words rounded-full bg-[var(--kg-surface)] px-4 py-5 text-2xl font-extrabold text-[var(--kg-status-late-fg)] transition-colors hover:bg-[var(--kg-status-late-bg)] active:scale-[0.99]"
          >
            {acceptLabel}
          </button>
        </form>
        <form action={declineAction}>
          <input type="hidden" name="order_id" value={order.id} />
          <button
            type="submit"
            className="min-h-16 w-full whitespace-normal break-words rounded-full border-2 border-white bg-red-800 px-4 py-4 text-lg font-bold text-white transition-colors hover:bg-red-900 active:scale-[0.99]"
          >
            Recusar (vai para outro colega)
          </button>
        </form>
      </div>
      <p className="w-full min-w-0 max-w-md break-words text-sm leading-relaxed text-white">
        Este alerta domina o KataGrowth aberto/instalado. Ele não bloqueia outros aplicativos do
        celular — para isso seria preciso um aplicativo nativo.
      </p>
    </Dialog>
  );
}

/** Botao para manter tela cheia + acordada durante o turno. */
export function ShiftScreenLock() {
  const [on, setOn] = useState(false);
  async function enable() {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      /* navegador não permitiu: segue sem tela cheia */
    }
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<unknown> };
    };
    await nav.wakeLock?.request("screen").catch(() => null);
    setOn(true);
  }
  return (
    <button
      type="button"
      onClick={enable}
      className="min-h-11 shrink-0 whitespace-nowrap rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-2 text-sm font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)]"
    >
      {on ? "Tela cheia ativada" : "Tela cheia no turno"}
    </button>
  );
}
