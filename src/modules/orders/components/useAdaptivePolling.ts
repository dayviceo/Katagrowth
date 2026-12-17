"use client";

/**
 * Polling adaptativo do cliente (Sprint Estabilidade P0-1):
 * - aba oculta PAUSA (sem gastar Worker/bateria em segundo plano);
 * - ao voltar para a aba, poll IMEDIATO e retoma o ritmo;
 * - erro aplica backoff (base -> 2x -> teto 30s, nextPollDelayMs) e o
 *   sucesso zera o contador — não martela um Worker já no limite (1102).
 * A logica de ritmo e pura (modules/orders/polling); aqui só o timer.
 */
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  confirmVersion,
  decideVersionPoll,
  initialVersionPollState,
  nextPollDelayMs,
  shouldPoll,
  type VersionPollState,
} from "@/modules/orders/polling";

/** poll retorna true no sucesso, false no erro (para o backoff). */
export function useAdaptivePoll(
  poll: () => Promise<boolean>,
  baseMs: number,
  enabled = true,
): void {
  const pollRef = useRef(poll);
  pollRef.current = poll;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: number | undefined;
    let errors = 0;
    let running = false;

    const schedule = () => {
      if (cancelled || !shouldPoll(document.visibilityState)) return;
      timer = window.setTimeout(() => void run(), nextPollDelayMs(baseMs, errors));
    };
    const run = async () => {
      if (cancelled || running || !shouldPoll(document.visibilityState)) return;
      running = true;
      let ok = false;
      try {
        ok = await pollRef.current();
      } catch {
        ok = false;
      }
      running = false;
      if (cancelled) return;
      errors = ok ? 0 : errors + 1;
      schedule();
    };
    const onVisibility = () => {
      if (shouldPoll(document.visibilityState)) {
        window.clearTimeout(timer);
        void run();
      } else {
        window.clearTimeout(timer);
      }
    };

    void run();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [baseMs, enabled]);
}

/**
 * Telas de operação: polla a versão leve e só faz router.refresh()
 * (SSR inteiro) quando a assinatura dos pedidos abertos muda.
 * initialSignature e a assinatura calculada no servidor a partir da
 * lista já renderizada; null = primeiro poll vira a base, sem refresh
 * (ex.: Pedidos filtrado por status fechado).
 */
export function useOrdersVersionRefresh(
  initialSignature: string | null,
  baseMs: number,
): void {
  const router = useRouter();
  const stateRef = useRef<VersionPollState>(initialVersionPollState(initialSignature));

  // Pagina re-renderizou (refresh pousou ou ação do usuário): a
  // assinatura vinda do servidor e a confirmada.
  useEffect(() => {
    stateRef.current =
      initialSignature === null
        ? initialVersionPollState(null)
        : confirmVersion(stateRef.current, initialSignature);
  }, [initialSignature]);

  useAdaptivePoll(
    async () => {
      const res = await fetch("/api/manager/orders-version", { cache: "no-store" });
      if (!res.ok) return false;
      const data = (await res.json()) as { signature?: string };
      if (typeof data.signature !== "string") return false;
      const decision = decideVersionPoll(stateRef.current, data.signature, Date.now(), {
        confirmOnRefresh: initialSignature === null,
      });
      stateRef.current = decision.state;
      if (decision.refresh) router.refresh();
      return true;
    },
    baseMs,
  );
}
