"use client";

/**
 * Navegação do painel com tela atual marcada em navegação de cliente
 * (Sprint 2 Confiança P1, Parte B).
 *
 * O layout é Server Component e persiste entre telas: calcular o
 * item ativo lá (header x-pathname) congelava o menu na primeira
 * tela carregada. Aqui o usePathname acompanha cada navegação,
 * incluindo sub-rotas (ex.: /manager/catalog/products/x marca
 * Cardápio; /manager exato só marca Dashboard).
 *
 * Os itens chegam prontos do servidor (navForRole: permissão por
 * função continua decidida lá). O badge de pedidos mantém o atributo
 * data-orders-badge que o GlobalOrderAlert atualiza via DOM — por
 * isso o spinner de navegação é um nó sempre presente (só muda de
 * classe) e nunca é inserido/removido antes do badge, para o React
 * não recriar o badge e apagar a contagem.
 *
 * Indicador imediato: ao tocar num item, ele mostra spinner e uma
 * barra fina no topo até o pathname mudar (teto de segurança de
 * 10s, para nunca ficar girando se a navegação falhar).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isManagerNavActive } from "@/lib/manager/nav-active";

export interface ManagerNavLinkItem {
  href: string;
  label: string;
}

/** Ícones de navegação (SVG inline, sem dependência nova). */
const NAV_ICONS: Record<string, string> = {
  "/manager": "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  "/manager/orders": "M6 3h12l-1 18H7L6 3zm3 4h6M9 11h6",
  "/manager/kitchen": "M5 21v-6a7 7 0 1 1 14 0v6M3 21h18M12 4V2",
  "/manager/waiter": "M4 17h16M5 17a7 7 0 0 1 14 0M12 10V8M10 8h4M3 21h18",
  "/manager/courier": "M4 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0zm12 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM6 17h6l2-6h4M14 5h3l1 6",
  "/manager/team": "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-6 9a6 6 0 0 1 12 0M17 11a4 4 0 0 0-2-7M18 14a6 6 0 0 1 3 5",
  "/manager/finance": "M4 20V10M10 20V4M16 20v-8M22 20H2",
  "/manager/catalog": "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4",
  "/manager/addons": "M12 5v14M5 12h14",
  "/manager/identity": "M12 3l2.5 5.5L20 9l-4 4 1 6-5-2.7L7 19l1-6-4-4 5.5-.5z",
  "/manager/qr": "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM20 17v3h-3",
  "/manager/domains": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18",
  "/manager/settings": "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  "/manager/subscription": "M4 7h16v10H4zM4 10h16",
  "/manager/support": "M12 21a9 9 0 1 0-9-9M12 8v5M12 16.5v.5",
  "/manager/stats": "M4 20h16M7 16v-5M12 16V8M17 16v-8",
};

function NavIcon({ href, className = "h-5 w-5" }: { href: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`} aria-hidden="true">
      <path d={NAV_ICONS[href] ?? NAV_ICONS["/manager"]} />
    </svg>
  );
}

function BellIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={`${className} shrink-0`} aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}

/** Spinner sempre no DOM (só a classe muda) — ver nota do badge acima. */
function PendingSpinner({ pending, className = "h-4 w-4" }: { pending: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={
        pending
          ? `${className} shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent opacity-80`
          : "hidden"
      }
    />
  );
}

/** Badge de pedidos pendentes, preenchido pelo GlobalOrderAlert. */
function OrdersBadge({ className = "ml-auto" }: { className?: string }) {
  return (
    <span
      data-orders-badge
      className={`${className} hidden min-w-5 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-xs font-extrabold text-white`}
      aria-label="pedidos pendentes para você"
    />
  );
}

const PENDING_TIMEOUT_MS = 10000;

/** Estado "navegando para X": nasce no toque, morre na troca de rota. */
function usePendingNav(pathname: string | null) {
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) return;
    const timer = window.setTimeout(() => setPendingHref(null), PENDING_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [pendingHref]);

  const startPending = (href: string) => (event: React.MouseEvent) => {
    // Clique com modificador/botão do meio abre outra aba: sem spinner.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (isManagerNavActive(pathname, href)) return; // já está nesta tela
    setPendingHref(href);
  };

  return { pendingHref, startPending };
}

/** Barra fina imediata no topo enquanto a próxima tela carrega. */
function PendingBar({ pending }: { pending: boolean }) {
  if (!pending) return null;
  return (
    <div
      data-nav-pending
      role="status"
      aria-label="Carregando tela"
      className="fixed inset-x-0 top-0 z-[60] h-1 animate-pulse bg-brand-600"
    />
  );
}

export function ManagerNav({
  items,
  variant,
  unread = 0,
}: {
  items: ManagerNavLinkItem[];
  variant: "sidebar" | "chips" | "bottom";
  unread?: number;
}) {
  const pathname = usePathname();
  const { pendingHref, startPending } = usePendingNav(pathname);
  const chipsRef = useRef<HTMLElement | null>(null);

  // Chips roláveis: traz a tela atual para o centro sem rolar a página.
  useEffect(() => {
    if (variant !== "chips") return;
    const container = chipsRef.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!container || !active) return;
    container.scrollLeft = active.offsetLeft - (container.clientWidth - active.clientWidth) / 2;
  }, [variant, pathname]);

  if (variant === "sidebar") {
    return (
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Painel do restaurante">
        <PendingBar pending={pendingHref !== null} />
        {items.map((item) => {
          const active = isManagerNavActive(pathname, item.href);
          const pending = pendingHref === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={startPending(item.href)}
              aria-current={active ? "page" : undefined}
              aria-busy={pending || undefined}
              className={`kg-nav-link ${active ? "bg-brand-600 font-extrabold text-white hover:bg-brand-600" : ""}`}
            >
              <NavIcon href={item.href} />
              <span className="truncate">{item.label}</span>
              {item.href === "/manager/orders" && <OrdersBadge />}
              <PendingSpinner pending={pending} />
            </Link>
          );
        })}
      </nav>
    );
  }

  if (variant === "chips") {
    return (
      <nav
        ref={chipsRef}
        className="flex gap-1.5 overflow-x-auto px-4 pb-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Painel do restaurante"
      >
        <PendingBar pending={pendingHref !== null} />
        {items.map((item) => {
          const active = isManagerNavActive(pathname, item.href);
          const pending = pendingHref === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={startPending(item.href)}
              aria-current={active ? "page" : undefined}
              aria-busy={pending || undefined}
              className={`kg-chip shrink-0 ${active ? "border-brand-600 bg-brand-600 font-extrabold text-white" : "border-ink-200 bg-white text-ink-700"}`}
            >
              {item.label}
              {item.href === "/manager/orders" && <OrdersBadge className="ml-1.5" />}
              <PendingSpinner pending={pending} />
            </Link>
          );
        })}
      </nav>
    );
  }

  // Barra inferior (celular): principais + Avisos, ao alcance do polegar.
  const bottomItems = items.slice(0, 4);
  const notificationsActive = isManagerNavActive(pathname, "/manager/notifications");
  const notificationsPending = pendingHref === "/manager/notifications";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-soft lg:hidden" aria-label="Ações principais">
      <PendingBar pending={pendingHref !== null} />
      <div className="mx-auto flex max-w-lg">
        {bottomItems.map((item) => {
          const active = isManagerNavActive(pathname, item.href);
          const pending = pendingHref === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={startPending(item.href)}
              aria-current={active ? "page" : undefined}
              aria-busy={pending || undefined}
              className={`kg-bottom-link ${active ? "bg-brand-50 font-extrabold text-brand-700 shadow-[inset_0_3px_0_0_#146c3e]" : ""}`}
            >
              <NavIcon href={item.href} className="h-6 w-6" />
              <span className="max-w-full truncate">{item.label}</span>
              {item.href === "/manager/orders" && (
                <span data-orders-badge className="absolute right-2 top-1.5 hidden min-w-5 rounded-full bg-red-600 px-1 py-0.5 text-center text-xs font-extrabold text-white" />
              )}
              <PendingSpinner pending={pending} className="absolute left-2 top-1.5 h-4 w-4" />
            </Link>
          );
        })}
        <Link
          href="/manager/notifications"
          onClick={startPending("/manager/notifications")}
          aria-current={notificationsActive ? "page" : undefined}
          aria-busy={notificationsPending || undefined}
          aria-label={`Avisos${unread > 0 ? `, ${unread} não lidos` : ""}`}
          className={`kg-bottom-link ${notificationsActive ? "bg-brand-50 font-extrabold text-brand-700 shadow-[inset_0_3px_0_0_#146c3e]" : ""}`}
        >
          <BellIcon className="h-6 w-6" />
          Avisos
          {unread > 0 && <span className="absolute right-2 top-1.5 min-w-5 rounded-full bg-red-600 px-1 py-0.5 text-center text-xs font-extrabold text-white">{unread}</span>}
          <PendingSpinner pending={notificationsPending} className="absolute left-2 top-1.5 h-4 w-4" />
        </Link>
      </div>
    </nav>
  );
}

/** Link de Avisos (rodapé da sidebar e topo do celular), também com tela atual. */
export function ManagerNotificationsLink({
  variant,
  unread = 0,
}: {
  variant: "sidebar" | "header";
  unread?: number;
}) {
  const pathname = usePathname();
  const { pendingHref, startPending } = usePendingNav(pathname);
  const active = isManagerNavActive(pathname, "/manager/notifications");
  const pending = pendingHref === "/manager/notifications";
  const label = `Avisos${unread > 0 ? `, ${unread} não lidos` : ""}`;

  if (variant === "sidebar") {
    return (
      <Link
        href="/manager/notifications"
        onClick={startPending("/manager/notifications")}
        aria-current={active ? "page" : undefined}
        aria-busy={pending || undefined}
        aria-label={label}
        className={`kg-nav-link ${active ? "bg-brand-600 font-extrabold text-white hover:bg-brand-600" : ""}`}
      >
        <BellIcon />
        Avisos
        {unread > 0 && <span className="ml-auto rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-extrabold">{unread}</span>}
        <PendingSpinner pending={pending} />
      </Link>
    );
  }

  return (
    <Link
      href="/manager/notifications"
      onClick={startPending("/manager/notifications")}
      aria-current={active ? "page" : undefined}
      aria-busy={pending || undefined}
      aria-label={label}
      className={`relative inline-flex min-h-11 items-center rounded-full border px-4 text-base font-bold shadow-soft ${
        active ? "border-brand-600 bg-brand-50 text-brand-700" : "border-ink-200 bg-white text-ink-900"
      }`}
    >
      Avisos
      {unread > 0 && <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-extrabold text-white">{unread}</span>}
      <PendingSpinner pending={pending} />
    </Link>
  );
}
