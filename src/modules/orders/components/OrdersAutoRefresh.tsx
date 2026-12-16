"use client";

/**
 * FOOD ORDER - atualizacao quase em tempo real no Manager.
 * Polling curto via router.refresh; pedido novo ganha destaque e bip.
 * A preferencia de som e PERSISTENTE por restaurante (localStorage):
 * recarregar, cair a internet ou reiniciar o navegador nao desliga.
 * Limite honesto: o navegador exige um gesto para liberar audio
 * (autoplay) — o primeiro clique/toque libera; aba fechada, sem som.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function OrdersAutoRefresh({
  tenantId,
  orderIds,
  newOrderIds,
}: {
  tenantId: string;
  orderIds: string[];
  newOrderIds: string[];
}) {
  const router = useRouter();
  const storageKey = `katagrowth:orders-sound:${tenantId}`;
  const [sound, setSound] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      setSound(window.localStorage.getItem(storageKey) === "on");
    } catch {
      /* localStorage indisponivel: som comeca desligado */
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

  useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), 10000);
    return () => window.clearInterval(timer);
  }, [router]);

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
        /* audio indisponivel: destaque visual continua */
      }
    }
  }, [orderIds, newOrderIds, sound]);

  function toggleSound(on: boolean) {
    setSound(on);
    try {
      window.localStorage.setItem(storageKey, on ? "on" : "off");
    } catch {
      /* sem localStorage: vale so nesta sessao */
    }
    if (on) unlockAudio();
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2 text-sm text-neutral-700">
        <input type="checkbox" checked={sound} onChange={(e) => toggleSound(e.target.checked)} />
        Som ao chegar pedido novo (fica ligado mesmo recarregando, com esta tela aberta)
      </label>
      {sound && !audioReady && (
        <p className="text-xs font-medium text-amber-700">
          Som ligado — toque ou clique uma vez na tela para o navegador liberar o audio.
        </p>
      )}
      {sound && audioReady && <p className="text-xs text-green-700">Som ligado e liberado neste aparelho.</p>}
    </div>
  );
}
