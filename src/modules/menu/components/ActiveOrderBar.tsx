"use client";

/**
 * Faixa persistente "Acompanhar pedido" no cardápio.
 * Feedback da Fábia Vitória (2026-12-16): depois de pedir, o cliente
 * não achava onde acompanhar o processo do pedido. O pedido fica
 * salvo no aparelho (token é a chave, sem login) e esta faixa fixa
 * mostra código + etapa atual, levando ao acompanhamento em um
 * toque. Pedido concluído/cancelado continua visível por até 24h
 * (com botão de fechar); token inválido limpa o salvo sozinho.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  activeOrderStorageKey,
  isActiveOrderStatus,
  parseSavedOrder,
  trackingMessage,
  type SavedOrder,
} from "@/modules/orders/customer";
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";

interface ActiveOrderState {
  saved: SavedOrder;
  status: OrderStatus;
  shortCode: string | null;
  title: string;
}

const FINAL_VISIBLE_MS = 24 * 60 * 60 * 1000;

export function ActiveOrderBar({ tenantSlug }: { tenantSlug: string }) {
  const [state, setState] = useState<ActiveOrderState | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Publica a altura da faixa para a faixa de mesa e as categorias
  // grudarem abaixo dela, sem sobreposição.
  useEffect(() => {
    const el = barRef.current;
    if (!el) {
      document.documentElement.style.setProperty("--active-order-h", "0px");
      return;
    }
    const update = () =>
      document.documentElement.style.setProperty("--active-order-h", `${el.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      observer.disconnect();
      document.documentElement.style.setProperty("--active-order-h", "0px");
    };
  }, [state]);

  const load = useCallback(async () => {
    let saved: SavedOrder | null = null;
    try {
      saved = parseSavedOrder(window.localStorage.getItem(activeOrderStorageKey(tenantSlug)));
    } catch {
      saved = null;
    }
    if (!saved) {
      setState(null);
      return;
    }
    try {
      const res = await fetch(`/api/orders/${saved.token}`, { cache: "no-store" });
      if (res.status === 404) {
        try {
          window.localStorage.removeItem(activeOrderStorageKey(tenantSlug));
        } catch {
          /* sem storage */
        }
        setState(null);
        return;
      }
      if (!res.ok) return; // mantém o último estado conhecido
      const order = (await res.json()) as {
        status: OrderStatus;
        short_code: string | null;
        fulfillment: Fulfillment;
        table_number: number | null;
        delivery_started_at: string | null;
      };
      const isFinal = !isActiveOrderStatus(order.status);
      if (isFinal && Date.now() - Date.parse(saved.placedAt) > FINAL_VISIBLE_MS) {
        setState(null);
        return;
      }
      setState({
        saved,
        status: order.status,
        shortCode: order.short_code ?? saved.shortCode,
        title: trackingMessage(order).title,
      });
    } catch {
      /* sem conexão: faixa volta quando a rede voltar */
    }
  }, [tenantSlug]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  if (!state) return null;

  const isFinal = !isActiveOrderStatus(state.status);

  function dismiss() {
    try {
      window.localStorage.removeItem(activeOrderStorageKey(tenantSlug));
    } catch {
      /* sem storage */
    }
    setState(null);
  }

  return (
    <div
      ref={barRef}
      className="kg-pop sticky top-0 z-40 flex min-h-12 items-stretch gap-1 bg-ink-950/95 text-white shadow-[0_14px_30px_-18px_rgba(0,0,0,0.75)] backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      <a
        href={`/pedido/${state.saved.token}`}
        className="flex min-w-0 flex-1 items-center gap-2.5 px-4 py-2 text-left"
      >
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${isFinal ? "bg-ink-300" : "animate-pulse bg-emerald-300"}`}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 break-words text-sm font-bold leading-snug">
          Acompanhar pedido{state.shortCode ? ` ${state.shortCode}` : ""} · {state.title}
        </span>
        <span className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-sm font-extrabold text-ink-950 shadow-[0_6px_16px_-8px_rgba(0,0,0,0.6)]">
          Ver andamento
        </span>
      </a>
      {isFinal && (
        <button
          type="button"
          onClick={dismiss}
          aria-label="Fechar aviso do pedido"
          className="flex w-11 shrink-0 items-center justify-center text-lg font-bold text-white"
        >
          ✕
        </button>
      )}
    </div>
  );
}
