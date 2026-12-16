"use client";

/**
 * FOOD ORDER - atualização quase em tempo real no Manager.
 * Polling leve de versao (orders-version); router.refresh() so quando
 * a assinatura dos pedidos abertos muda (Sprint Estabilidade P0-1).
 * Pedido novo ganha destaque e bip.
 * A preferência de som é PERSISTENTE por restaurante (localStorage):
 * recarregar, cair a internet ou reiniciar o navegador não desliga.
 * Limite honesto: o navegador exige um gesto para liberar áudio
 * (autoplay) — o primeiro clique/toque libera; aba fechada, sem som.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useOrdersVersionRefresh } from "@/modules/orders/components/useAdaptivePolling";

export function OrdersAutoRefresh({
  tenantId,
  orderIds,
  newOrderIds,
  initialSignature,
}: {
  tenantId: string;
  orderIds: string[];
  newOrderIds: string[];
  /** Assinatura dos abertos ja renderizados; null = base no 1o poll. */
  initialSignature: string | null;
}) {
  const storageKey = `katagrowth:orders-sound:${tenantId}`;
  const [sound, setSound] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      setSound(window.localStorage.getItem(storageKey) === "on");
    } catch {
      /* localStorage indisponível: som começa desligado */
    }
  }, [storageKey]);

  const unlockAudio = useCallback(() => {
    try {
      if (!audioCtx.current) audioCtx.current = new AudioContext();
      void audioCtx.current.resume().then(() => {
        setAudioReady(audioCtx.current?.state === "running");
      });
    } catch {
      setAudioReady(false);
    }
  }, []);

  useEffect(() => {
    if (!sound || audioReady) return;
    const onGesture = () => unlockAudio();
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("keydown", onGesture);
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [sound, audioReady, unlockAudio]);

  useOrdersVersionRefresh(initialSignature, 8000);

  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(orderIds);
      return;
    }
    const fresh = newOrderIds.filter((id) => !seen.current!.has(id));
    orderIds.forEach((id) => seen.current!.add(id));
    if (fresh.length > 0 && sound) {
      try {
        if (!audioCtx.current) audioCtx.current = new AudioContext();
        const ctx = audioCtx.current;
        void ctx.resume();
        const beep = (at: number) => {
          const osc = ctx.createOscillator();
          osc.frequency.value = 880;
          osc.connect(ctx.destination);
          osc.start(at);
          osc.stop(at + 0.22);
        };
        beep(ctx.currentTime);
        beep(ctx.currentTime + 0.3);
        setAudioReady(ctx.state === "running");
      } catch {
        /* áudio indisponível: destaque visual continua */
      }
    }
  }, [orderIds, newOrderIds, sound]);

  function toggleSound(on: boolean) {
    setSound(on);
    try {
      window.localStorage.setItem(storageKey, on ? "on" : "off");
    } catch {
      /* sem localStorage: vale só nesta sessão */
    }
    if (on) unlockAudio();
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-2xl border border-ink-200 bg-white px-3.5 py-2 text-base font-semibold text-ink-950 shadow-soft">
        <input
          type="checkbox"
          checked={sound}
          onChange={(e) => toggleSound(e.target.checked)}
          className="h-5 w-5 shrink-0 accent-brand-600"
        />
        Som ao chegar pedido novo
        <span className="text-sm font-normal text-ink-700">(fica ligado mesmo recarregando, com esta tela aberta)</span>
      </label>
      {sound && !audioReady && (
        <p className="text-sm font-semibold text-amber-900" role="status">
          Som ligado — toque ou clique uma vez na tela para o navegador liberar o áudio.
        </p>
      )}
      {sound && audioReady && <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-800" role="status"><span className="h-2 w-2 shrink-0 rounded-full bg-brand-700" aria-hidden="true" />Som ligado e liberado neste aparelho.</p>}
    </div>
  );
}
