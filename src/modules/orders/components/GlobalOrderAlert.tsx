"use client";

/**
 * ALERTA GLOBAL DE PEDIDO (prioridade independente da aba).
 * Montado no layout do Manager: polling leve em
 * /api/manager/order-alerts; pedido relevante para a função de quem
 * esta logado abre alerta prioritario por cima de QUALQUER tela
 * (dono incluido), com som repetido (respeita a preferencia de som
 * existente), vibracao e acoes reais (aceitar, pegar, recusar).
 * Dispensar ("Agora não") não apaga: badge no topo continua e o
 * alerta volta em 60s se continuar sem aceite.
 * Sem duplicar: na tela Pedidos/Cozinha o alerta não abre por cima
 * (a própria tela já e a prioridade, com som/flash locais e botoes);
 * na tela Garçom/Entregas, atribuição aguardando aceite continua com
 * o alerta tela cheia próprio (AssignmentAlert). Badge vale sempre.
 * Limite honesto: aba fechada não apita (push e outra camada).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatBRL } from "@/lib/format";
import type { MemberRole } from "@/lib/auth/roles";
import {
  ALERT_POLL_MS,
  ALERT_RENOTIFY_MS,
  type OrderAction,
} from "@/modules/orders/operation";
import { operateOrderAction } from "@/app/(manager)/manager/orders/actions";
import { useAdaptivePoll } from "@/modules/orders/components/useAdaptivePolling";
import { Dialog } from "@/components/ui/dialog";

interface AlertOrder {
  id: string;
  shortCode: string | null;
  status: string;
  fulfillment: string;
  destination: string;
  customerName: string | null;
  totalCents: number;
  createdAt: string;
  nextStep: string;
  actions: OrderAction[];
}

const ACTION_LABEL: Partial<Record<OrderAction, string>> = {
  accept: "Aceitar pedido",
  prepare: "Começar preparo",
  take_ready: "Pegar e levar",
  decline_assignment: "Recusar",
};

export function GlobalOrderAlert({
  tenantId,
  role,
}: {
  tenantId: string;
  role: MemberRole;
}) {
  const pathname = usePathname() ?? "/manager";
  const [orders, setOrders] = useState<AlertOrder[]>([]);
  const [pending, setPending] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const storageKey = `katagrowth:orders-sound:${tenantId}`;
  const dismissKey = `katagrowth:alert-dismissed:${tenantId}`;

  useEffect(() => {
    try {
      setSound(window.localStorage.getItem(storageKey) === "on");
      const raw = window.sessionStorage.getItem(dismissKey);
      if (raw) setDismissedAt(JSON.parse(raw) as Record<string, number>);
    } catch {
      /* storage indisponível: vale só nesta sessão */
    }
  }, [storageKey, dismissKey]);

  // Polling adaptativo: aba oculta pausa, volta com poll imediato,
  // erro entra em backoff (8s -> 16s -> 30s) sem apagar o alerta atual.
  const poll = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch("/api/manager/order-alerts", { cache: "no-store" });
      if (!res.ok) return false;
      const data = (await res.json()) as { orders: AlertOrder[]; pending: number };
      setOrders(data.orders ?? []);
      setPending(data.pending ?? 0);
      setNow(Date.now());
      return true;
    } catch {
      return false;
    }
  }, []);

  useAdaptivePoll(poll, ALERT_POLL_MS);

  // Badge no topo (link Pedidos) + titulo da aba enquanto houver pendente.
  useEffect(() => {
    document.querySelectorAll("[data-orders-badge]").forEach((badge) => {
      badge.textContent = pending > 0 ? String(pending) : "";
      badge.classList.toggle("hidden", pending === 0);
    });
    const base = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = pending > 0 ? `(${pending}) ${base}` : base;
  }, [pending]);

  const visible = useMemo(() => {
    // Pedidos/Cozinha já sao a tela de prioridade (som/flash/botoes
    // proprios): não abrir outro alerta por cima nem duplicar som.
    if (pathname === "/manager/orders" || pathname === "/manager/kitchen") return [];
    return orders.filter((o) => {
      // Na tela da função, atribuição aguardando aceite já tem o
      // alerta tela cheia próprio (AssignmentAlert).
      const awaitingMine =
        o.status === "ready" && o.actions.includes("accept_assignment");
      if (awaitingMine && (pathname === "/manager/waiter" || pathname === "/manager/courier")) {
        return false;
      }
      const dismissed = dismissedAt[o.id];
      return dismissed === undefined || now - dismissed >= ALERT_RENOTIFY_MS;
    });
  }, [orders, pathname, dismissedAt, now]);

  const showing = visible.length > 0;

  // Som repetido + vibracao enquanto o alerta esta aberto.
  useEffect(() => {
    if (!showing) return;
    const alert = () => {
      if (sound) {
        try {
          audioRef.current ??= new AudioContext();
          const ctx = audioRef.current;
          void ctx.resume();
          const beep = (at: number, freq: number) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = freq;
            gain.gain.value = 0.15;
            osc.connect(gain).connect(ctx.destination);
            osc.start(at);
            osc.stop(at + 0.25);
          };
          beep(ctx.currentTime, 880);
          beep(ctx.currentTime + 0.32, 1174);
        } catch {
          /* autoplay bloqueado até o primeiro toque: visual/vibracao seguem */
        }
      }
      if ("vibrate" in navigator) navigator.vibrate([300, 120, 300]);
    };
    alert();
    const repeat = window.setInterval(alert, 2500);
    return () => {
      window.clearInterval(repeat);
      if ("vibrate" in navigator) navigator.vibrate(0);
    };
  }, [showing, sound]);

  function dismissAll() {
    const at = Date.now();
    const next = { ...dismissedAt };
    visible.forEach((o) => {
      next[o.id] = at;
    });
    setDismissedAt(next);
    setNow(at);
    try {
      window.sessionStorage.setItem(dismissKey, JSON.stringify(next));
    } catch {
      /* vale só nesta sessão */
    }
  }

  function enableSound() {
    setSound(true);
    try {
      window.localStorage.setItem(storageKey, "on");
      audioRef.current ??= new AudioContext();
      void audioRef.current.resume();
    } catch {
      /* sem audio: visual/vibracao seguem */
    }
  }

  if (!showing) return null;

  const acceptAssignmentLabel =
    role === "courier" ? "Aceitar e indo entregar" : "Aceitar e indo levar";

  // Casca única de diálogo, camada de alerta (z-[80]): foco preso e
  // movido para o painel (nenhum botão nasce armado), sem fechar por
  // fundo/Escape — sair é "Agora não" ou uma ação real do pedido.
  return (
    <Dialog
      role="alertdialog"
      layer="alert"
      label={`${visible.length} ${visible.length === 1 ? "pedido aguardando" : "pedidos aguardando"} você`}
      overlayClassName="flex items-start justify-center overflow-y-auto bg-red-800 p-4 text-white sm:items-center"
      panelClassName="w-full min-w-0 max-w-lg py-6"
    >
        <p className="animate-alert-pulse break-words text-center text-base font-extrabold uppercase tracking-[0.14em] text-white">
          Pedido aguardando — prioridade
        </p>
        <div className="mt-4 flex flex-col gap-3">
          {visible.map((order) => (
            <section key={order.id} className="min-w-0 rounded-2xl bg-[var(--kg-surface)] p-5 text-[var(--kg-text)] shadow-soft">
              <p className="break-words text-2xl font-black leading-tight">{order.destination}</p>
              <p className="mt-1 break-words text-base font-semibold text-[var(--kg-text)]">
                {order.shortCode ?? "Pedido"} · {formatBRL(order.totalCents)}
                {order.customerName ? ` · ${order.customerName}` : ""}
              </p>
              <p className="mt-2 break-words text-base font-medium text-[var(--kg-text)]">{order.nextStep}</p>
              <div className="mt-4 flex flex-col gap-2">
                {order.actions
                  .filter((a) => a !== "cancel" && a !== "nudge" && a !== "complete" && a !== "ready")
                  .map((action) => (
                    <form key={action} action={operateOrderAction}>
                      <input type="hidden" name="order_id" value={order.id} />
                      <input type="hidden" name="action" value={action} />
                      <input type="hidden" name="back_to" value={pathname} />
                      <button
                        type="submit"
                        className={
                          action === "decline_assignment"
                            ? "min-h-12 w-full whitespace-normal break-words rounded-full border-2 border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-3 text-base font-bold text-[var(--kg-text)]"
                            : "min-h-14 w-full whitespace-normal break-words rounded-full bg-[var(--kg-primary)] px-4 py-4 text-lg font-extrabold text-white shadow-soft transition-colors hover:bg-[var(--kg-primary-hover)] active:scale-[0.99]"
                        }
                      >
                        {action === "accept_assignment"
                          ? acceptAssignmentLabel
                          : (ACTION_LABEL[action] ?? action)}
                      </button>
                    </form>
                  ))}
              </div>
            </section>
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Link
            href="/manager/orders"
            className="flex min-h-12 w-full items-center justify-center break-words rounded-full bg-[var(--kg-surface)] px-4 py-3.5 text-center text-base font-extrabold text-[var(--kg-status-late-fg)]"
          >
            Abrir Pedidos ({pending} pendente{pending === 1 ? "" : "s"})
          </Link>
          <button
            type="button"
            onClick={dismissAll}
            className="min-h-12 w-full whitespace-normal break-words rounded-full border-2 border-white px-4 py-3 text-base font-bold text-white"
          >
            Agora não (volta em 1 min se continuar pendente)
          </button>
          {!sound && (
            <button
              type="button"
              onClick={enableSound}
              className="min-h-11 w-full break-words px-4 py-2 text-base font-semibold text-white underline underline-offset-2"
            >
              Ativar som de aviso neste aparelho
            </button>
          )}
        </div>
        <p className="mt-4 break-words rounded-2xl bg-[var(--kg-surface)] px-4 py-3.5 text-center text-base font-semibold leading-relaxed text-[var(--kg-status-late-fg)]">
          O selo em Pedidos continua enquanto houver pendência. Com a aba fechada não há som —
          mantenha o KataGrowth aberto ou instalado durante o turno.
        </p>
    </Dialog>
  );
}
