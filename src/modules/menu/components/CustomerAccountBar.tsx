"use client";

/**
 * Escolha discreta e não bloqueante no cardápio: continuar como
 * convidado (padrão, pedido igual) ou entrar/criar conta opcional.
 * Logado: mostra o nome, pré-preenche o checkout a partir do perfil
 * da conta (customer_profiles) gravando no perfil do aparelho que o
 * OrderCart já usa, e permite sair. `tone="dark"` acompanha o
 * template Premium (fundo escuro).
 *
 * Mesa do QR preservada (auditoria comercial 2026-12-16, P1-10):
 * Entrar/Criar conta (e Sair) carregam o retorno completo
 * /menu/<slug>?mesa=N&qr=TOKEN no `next`; login/cadastro/Google e o
 * esqueci-senha devolvem o cliente ao mesmo cardápio, na mesma mesa.
 * A barra alinha na largura do cardápio (MENU_CONTAINER_CLASS) sem
 * perder o fundo de ponta a ponta.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  CUSTOMER_PROFILE_KEY,
  ORDER_HISTORY_KEY,
  parseCustomerProfile,
  parseOrderHistory,
  serializeCustomerProfile,
  trackingMessage,
  type SavedOrder,
} from "@/modules/orders/customer";
import { formatDateTime } from "@/lib/format";
import type { Fulfillment, OrderStatus } from "@/modules/orders/types";
import { signOutCustomer } from "@/app/cliente/actions";
import { MENU_CONTAINER_CLASS } from "@/modules/menu/components/templates/shared";


interface RecentOrder extends SavedOrder {
  statusTitle: string | null;
  status: OrderStatus | null;
}

/**
 * "Meus pedidos": pedidos recentes salvos neste aparelho (token é a
 * chave, sem login), com a etapa atual de cada um e toque para
 * acompanhar. Logado ou convidado, o cliente reencontra o pedido
 * sem depender do link solto.
 */
function MyOrders({ dark }: { dark: boolean }) {
  const [open, setOpen] = useState(false);
  const [orders, setOrders] = useState<RecentOrder[] | null>(null);

  useEffect(() => {
    try {
      const history = parseOrderHistory(window.localStorage.getItem(ORDER_HISTORY_KEY));
      setOrders(history.map((entry) => ({ ...entry, statusTitle: null, status: null })));
    } catch {
      setOrders([]);
    }
  }, []);

  useEffect(() => {
    if (!open || !orders || orders.length === 0) return;
    let cancelled = false;
    (async () => {
      const updated = await Promise.all(
        orders.map(async (entry) => {
          try {
            const res = await fetch(`/api/orders/${entry.token}`, { cache: "no-store" });
            if (!res.ok) return entry;
            const order = (await res.json()) as {
              status: OrderStatus;
              short_code: string | null;
              fulfillment: Fulfillment;
              table_number: number | null;
              delivery_started_at: string | null;
            };
            return {
              ...entry,
              shortCode: order.short_code ?? entry.shortCode,
              status: order.status,
              statusTitle: trackingMessage(order).title,
            };
          } catch {
            return entry;
          }
        }),
      );
      if (!cancelled) setOrders(updated);
    })();
    return () => {
      cancelled = true;
    };
    // Busca ao abrir; o acompanhamento em si atualiza sozinho.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!orders || orders.length === 0) return null;

  const buttonClass = dark
    ? "inline-flex min-h-11 items-center rounded-[10px] border border-ink-600 bg-ink-900 px-3.5 py-1 font-bold text-white transition-colors hover:bg-ink-800"
    : "inline-flex min-h-11 items-center rounded-[10px] border border-ink-300 bg-white px-3.5 py-1 font-bold text-ink-800 transition-colors hover:border-[var(--menu-primary-strong,#146c3e)] hover:text-[var(--menu-primary-strong,#146c3e)]";

  return (
    <span className="contents">
      <button
        type="button"
        className={buttonClass}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Meus pedidos ({orders.length})
      </button>
      {open && (
        <span
          className={`order-last flex w-full flex-col gap-1.5 pb-1.5 ${dark ? "text-ink-100" : "text-ink-800"}`}
        >
          {orders.slice(0, 5).map((entry) => (
            <a
              key={entry.token}
              href={`/pedido/${entry.token}`}
              className={`flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-xl border px-3.5 py-2 ${
                dark ? "border-ink-700 bg-ink-900" : "border-ink-200 bg-ink-50"
              }`}
            >
              <span className="min-w-0 break-words font-bold">
                Pedido{entry.shortCode ? ` ${entry.shortCode}` : ""} · {entry.tenantSlug}
              </span>
              <span className="shrink-0 text-sm">
                {entry.statusTitle ?? "Ver andamento"} · {formatDateTime(entry.placedAt)}
              </span>
            </a>
          ))}
          <span className={`text-xs ${dark ? "text-ink-300" : "text-ink-600"}`}>
            Pedidos salvos neste aparelho. Toque para acompanhar cada um.
          </span>
        </span>
      )}
    </span>
  );
}

export function CustomerAccountBar({
  tenantSlug,
  tone = "light",
  tableNumber = null,
  qrToken = null,
}: {
  tenantSlug: string;
  tone?: "light" | "dark";
  /** Mesa do QR (?mesa=N&qr=TOKEN), para o retorno do login não perdê-la. */
  tableNumber?: number | null;
  qrToken?: string | null;
}) {
  const [name, setName] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const tableQuery = new URLSearchParams();
  if (tableNumber !== null) tableQuery.set("mesa", String(tableNumber));
  if (qrToken) tableQuery.set("qr", qrToken);
  const menuPath = `/menu/${tenantSlug}${tableQuery.size > 0 ? `?${tableQuery.toString()}` : ""}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (cancelled) return;
        if (!user) {
          setChecked(true);
          return;
        }
        const { data: profile } = await supabase
          .from("customer_profiles")
          .select("name, phone, address, reference")
          .eq("user_id", user.id)
          .maybeSingle();
        if (cancelled) return;
        const accountName =
          profile?.name ??
          (user.user_metadata?.name as string | undefined) ??
          user.email ??
          "Cliente";
        setName(accountName);
        // Pré-preenchimento: perfil da conta completa o do aparelho
        // sem apagar o que o cliente já digitou neste aparelho.
        const saved = parseCustomerProfile(window.localStorage.getItem(CUSTOMER_PROFILE_KEY));
        window.localStorage.setItem(
          CUSTOMER_PROFILE_KEY,
          serializeCustomerProfile({
            name: saved?.name || profile?.name || accountName,
            phone: saved?.phone || profile?.phone || "",
            address: saved?.address || profile?.address || "",
            reference: saved?.reference || profile?.reference || "",
          }),
        );
      } catch {
        /* sem sessão/configuração: segue como convidado */
      } finally {
        if (!cancelled) setChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!checked) return null;

  const dark = tone === "dark";
  const shell = dark
    ? "border-b border-ink-700 bg-ink-950 text-ink-100"
    : "border-b-2 border-dashed border-ink-300 bg-white text-ink-800";
  const linkClass = dark
    ? "inline-flex min-h-11 items-center rounded-[10px] border border-ink-600 bg-ink-900 px-3.5 py-1 font-bold text-white transition-colors hover:bg-ink-800"
    : "inline-flex min-h-11 items-center rounded-[10px] border border-ink-300 bg-white px-3.5 py-1 font-bold text-ink-800 transition-colors hover:border-[var(--menu-primary-strong,#146c3e)] hover:text-[var(--menu-primary-strong,#146c3e)]";

  if (name) {
    return (
      <div className={`text-sm ${shell}`}>
        <div className={`${MENU_CONTAINER_CLASS} flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-1.5`}>
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--menu-primary-strong,#146c3e)] text-sm font-extrabold text-white" aria-hidden="true">
            {name.trim().charAt(0).toUpperCase() || "C"}
          </span>
          <span className="min-w-0 break-words">
            Olá, <strong className="break-all">{name}</strong>
          </span>
        </span>
        <span className="flex shrink-0 flex-wrap gap-2">
          <MyOrders dark={dark} />
        </span>
        <form action={signOutCustomer}>
          <input type="hidden" name="next" value={menuPath} />
          <button type="submit" className={linkClass}>
            Sair da conta
          </button>
        </form>
        </div>
      </div>
    );
  }

  return (
    <div className={`text-sm ${shell}`}>
        <div className={`${MENU_CONTAINER_CLASS} flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-1.5`}>
      <span className={dark ? "text-ink-100" : "text-ink-700"}>
        Convidado · conta opcional
      </span>
      <span className="flex shrink-0 flex-wrap gap-2">
        <MyOrders dark={dark} />
        <Link href={`/cliente/login?next=${encodeURIComponent(menuPath)}`} className={linkClass}>
          Entrar
        </Link>
        <Link href={`/cliente/cadastro?next=${encodeURIComponent(menuPath)}`} className={linkClass}>
          Criar conta
        </Link>
      </span>
        </div>
      </div>
  );
}
