"use client";

/**
 * EQUIPE E OPERACAO - polling + aviso sonoro/visual das telas de
 * operacao (cozinha, garcom, entregador). Reusa a MESMA preferencia
 * de som persistente por restaurante da tela de Pedidos. Apita quando
 * aparece um id novo na lista vigiada (pedido novo na cozinha ou nova
 * atribuicao para a pessoa). Limite honesto: aba fechada, sem aviso —
 * o navegador nao entrega push aqui.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useOrdersVersionRefresh } from "@/modules/orders/components/useAdaptivePolling";

export function OperationAutoRefresh({
  tenantId,
  watchIds,
  label,
  intervalMs = 8000,
  initialSignature,
  tone = "light",
}: {
  tenantId: string;
  /** Ids que, ao aparecerem, disparam o bip (novos/atribuidos). */
  watchIds: string[];
  label: string;
  intervalMs?: number;
  /** Assinatura dos abertos ja renderizados; null = base no 1o poll. */
  initialSignature: string | null;
  /**
   * "dark" = painel escuro da cozinha (fundo ink-900): texto branco
   * 16.53:1, aviso amber-300 11.46:1, "ligado" brand-300 7.51:1.
   * Padrao "light" mantem garcom/entregador como estavam.
   */
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  const storageKey = `katagrowth:orders-sound:${tenantId}`;
  const [sound, setSound] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      setSound(window.localStorage.getItem(storageKey) === "on");
    } catch {
      /* sem storage: som desligado */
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

  // Refresh total so quando a versao dos pedidos abertos muda;
  // aba oculta pausa e erro entra em backoff (P0-1, Erro 1102).
  useOrdersVersionRefresh(initialSignature, intervalMs);

  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(watchIds);
      return;
    }
    const fresh = watchIds.filter((id) => !seen.current!.has(id));
    watchIds.forEach((id) => seen.current!.add(id));
    if (fresh.length === 0) return;
    setFlash(true);
    const timer = window.setTimeout(() => setFlash(false), 4000);
    if (sound) {
      try {
        if (!audioCtx.current) audioCtx.current = new AudioContext();
        const ctx = audioCtx.current;
        void ctx.resume();
        const beep = (at: number, freq: number) => {
          const osc = ctx.createOscillator();
          osc.frequency.value = freq;
          osc.connect(ctx.destination);
          osc.start(at);
          osc.stop(at + 0.22);
        };
        beep(ctx.currentTime, 880);
        beep(ctx.currentTime + 0.3, 1174);
        setAudioReady(ctx.state === "running");
      } catch {
        /* audio indisponivel: destaque visual continua */
      }
    }
    return () => window.clearTimeout(timer);
  }, [watchIds, sound]);

  function toggleSound(on: boolean) {
    setSound(on);
    try {
      window.localStorage.setItem(storageKey, on ? "on" : "off");
    } catch {
      /* vale so nesta sessao */
    }
    if (on) unlockAudio();
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {flash && (
        <p className="w-full break-words rounded-xl bg-brand-600 px-4 py-3 text-center text-base font-bold text-white" role="alert">
          {label}
        </p>
      )}
      <label
        className={`flex min-h-11 min-w-0 cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 text-base leading-snug ${
          dark ? "text-white" : "text-ink-900"
        }`}
      >
        <input
          type="checkbox"
          checked={sound}
          onChange={(e) => toggleSound(e.target.checked)}
          className={`h-5 w-5 shrink-0 ${dark ? "accent-amber-400" : "accent-brand-600"}`}
        />
        <span className="font-semibold">Som de aviso</span>
        {sound && audioReady && (
          <span className={`text-sm font-semibold ${dark ? "text-brand-300" : "text-brand-800"}`}>ligado</span>
        )}
      </label>
      {sound && !audioReady && (
        <p
          className={`break-words text-sm font-semibold leading-relaxed ${dark ? "text-amber-300" : "text-amber-900"}`}
          role="status"
        >
          Toque uma vez na tela para liberar o som.
        </p>
      )}
    </div>
  );
}
