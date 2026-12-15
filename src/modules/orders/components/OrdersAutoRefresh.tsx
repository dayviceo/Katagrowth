"use client";

/**
 * FOOD ORDER - atualizacao quase em tempo real no Manager.
 * Polling curto via router.refresh; pedido novo (id nunca visto com
 * status received) ganha destaque visual e bip opcional (ligado pelo
 * usuario, sem prometer push com a tela fechada).
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function OrdersAutoRefresh({ orderIds, newOrderIds }: { orderIds: string[]; newOrderIds: string[] }) {
  const router = useRouter();
  const [sound, setSound] = useState(false);
  const seen = useRef<Set<string> | null>(null);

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
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        osc.frequency.value = 880;
        osc.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      } catch {
        /* audio indisponivel: destaque visual continua */
      }
    }
  }, [orderIds, newOrderIds, sound]);

  return (
    <label className="flex items-center gap-2 text-sm text-neutral-700">
      <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
      Som ao chegar pedido novo (com esta tela aberta)
    </label>
  );
}
