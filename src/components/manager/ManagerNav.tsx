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
 * não recriar o badge e apagar a contagem. A ordem no DOM é sempre
 * badge e depois spinner, como antes do agrupamento.
 *
 * Indicador imediato: ao tocar num item, ele mostra spinner e uma
 * barra fina no topo até o pathname mudar (teto de segurança de
 * 10s, para nunca ficar girando se a navegação falhar).
 *
 * Sprint UX/UI mobile (Parte A): sem chips duplicados no topo do
 * celular. A barra inferior mostra as telas principais + Avisos;
 * quem tem muitas telas (dono/gerente/atendente) ganha o botão
 * "Mais", que abre uma folha com todas as telas da função. Funções
 * com poucas telas (garçom: Pedidos/Garçom/Avisos) veem tudo direto
 * na barra, sem "Mais" e sem duplicação.
 *
 * Agrupamento + ação rápida central: folha "Mais" e sidebar exibem
 * as telas agrupadas (Operação/Financeiro/Administração, lógica
 * pura em src/lib/manager/nav-groups.ts sobre os itens já
 * filtrados por função). Quem tem muitas telas ganha ainda o botão
 * central "Ações" (+) na barra inferior, que abre atalhos de
 * operação (pedidos abertos, cozinha, QR das mesas, avisos) — não
 * é um segundo "Mais". Para caber em 360px sem espremer, a barra
 * de quem tem muitas telas fica Dashboard, Pedidos, [Ações], Mais,
 * Avisos (5 alvos): a Cozinha sai da barra, mas continua na folha
 * "Mais" (grupo Operação) e é atalho da ação rápida; o badge de
 * pedidos continua visível em Pedidos. Garçom/entregador/cozinha
 * (sem "Mais") não ganham botão central: a barra deles continua
 * direta (Pedidos, tela da função, Avisos), sem alvo a mais entre
 * eles e o trabalho.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { isManagerNavActive } from "@/lib/manager/nav-active";
import { groupNavItems, quickActionsForItems } from "@/lib/manager/nav-groups";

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
  "/manager/notifications": "M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20a2 2 0 0 0 4 0",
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

function MoreIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={`${className} shrink-0`} aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function PlusIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className={`${className} shrink-0`} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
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
      className={`${className} hidden min-w-5 shrink-0 rounded-full bg-[var(--kg-danger)] px-1.5 py-0.5 text-center text-xs font-extrabold text-[var(--kg-on-danger)]`}
      aria-label="pedidos pendentes para você"
    />
  );
}

/** Item ativo da sidebar (fundo primário tokenizado, claro/escuro). */
const SIDEBAR_ACTIVE_CLASS =
  "bg-[var(--kg-primary)] font-extrabold text-[var(--kg-on-primary)] hover:bg-[var(--kg-primary-hover)] hover:text-[var(--kg-on-primary)]";

/** Item ativo da barra inferior. */
const BOTTOM_ACTIVE_CLASS =
  "kg-status-ready font-extrabold shadow-[inset_0_3px_0_0_var(--kg-primary)]";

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
      className="fixed inset-x-0 top-0 z-[60] h-1 animate-pulse bg-[var(--kg-primary)]"
    />
  );
}

type NavSheetKind = "more" | "quick";

/**
 * Casca das folhas da barra inferior ("Mais" e "Ação rápida").
 * Fica abaixo do alerta global de pedido (z-40 < z-50): pedido
 * novo continua prioridade mesmo com a folha aberta. Fecha no X,
 * no fundo e no Escape; quem chama devolve o foco ao botão.
 */
function NavSheet({
  title,
  ariaLabel,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  ariaLabel: string;
  closeLabel: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  // Fecha com Escape, trava a rolagem do fundo e foca o fechar.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <button
        type="button"
        aria-label={closeLabel}
        onClick={onClose}
        className="absolute inset-0 h-full w-full"
        style={{ background: "color-mix(in srgb, var(--kg-text) 55%, transparent)" }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-3xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-pop" style={{ background: "var(--kg-surface)", color: "var(--kg-text)" }}
      >
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-[var(--kg-surface-2)]" aria-hidden="true" />
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="min-w-0 break-words text-lg font-extrabold tracking-tight">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="kg-btn-secondary inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Folha "Todas as telas" do botão Mais, agrupada por área. */
function MoreSheet({
  items,
  pathname,
  pendingHref,
  onNavigate,
  onClose,
}: {
  items: ManagerNavLinkItem[];
  pathname: string | null;
  pendingHref: string | null;
  onNavigate: (href: string) => (event: React.MouseEvent) => void;
  onClose: () => void;
}) {
  return (
    <NavSheet
      title="Todas as telas"
      ariaLabel="Todas as telas do painel"
      closeLabel="Fechar menu de telas"
      onClose={onClose}
    >
      <div className="space-y-5">
        {groupNavItems(items).map((group) => (
          <section key={group.id} aria-label={group.title}>
            <h3 className="mb-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--kg-muted)]">
              {group.title}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {group.items.map((item) => {
                const active = isManagerNavActive(pathname, item.href);
                const pending = pendingHref === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={(event) => {
                      onNavigate(item.href)(event);
                      onClose();
                    }}
                    aria-current={active ? "page" : undefined}
                    aria-busy={pending || undefined}
                    className={`flex min-h-14 min-w-0 items-center gap-2.5 rounded-2xl border px-3 py-2 text-[15px] font-semibold ${
                      active
                        ? "kg-status-ready font-extrabold"
                        : "kg-btn-secondary"
                    }`}
                  >
                    <NavIcon href={item.href} className="h-6 w-6" />
                    <span className="min-w-0 break-words">{item.label}</span>
                    {item.href === "/manager/orders" && <OrdersBadge />}
                    <PendingSpinner pending={pending} />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </NavSheet>
  );
}

/**
 * Folha "Ação rápida" do botão central: atalhos de operação para
 * rotas existentes (quickActionsForItems filtra pelo papel). Sem
 * badge de pedidos aqui de propósito: um badge montado com a folha
 * já aberta nasceria escondido/vazio (o GlobalOrderAlert só
 * atualiza na mudança da contagem) e passaria a impressão errada
 * de "nenhum pendente" — a contagem continua no Pedidos da barra.
 */
function QuickActionsSheet({
  items,
  pathname,
  pendingHref,
  onNavigate,
  onClose,
}: {
  items: ManagerNavLinkItem[];
  pathname: string | null;
  pendingHref: string | null;
  onNavigate: (href: string) => (event: React.MouseEvent) => void;
  onClose: () => void;
}) {
  return (
    <NavSheet
      title="Ação rápida"
      ariaLabel="Ações rápidas de operação"
      closeLabel="Fechar ações rápidas"
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        {quickActionsForItems(items).map((action) => {
          const active = isManagerNavActive(pathname, action.href);
          const pending = pendingHref === action.href;
          return (
            <Link
              key={action.href}
              href={action.href}
              onClick={(event) => {
                onNavigate(action.href)(event);
                onClose();
              }}
              aria-current={active ? "page" : undefined}
              aria-busy={pending || undefined}
              className={`flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border px-3 py-2.5 ${
                active ? "kg-status-ready" : "kg-btn-secondary"
              }`}
            >
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary-soft)] text-[var(--kg-on-primary-soft)]"
              >
                <NavIcon href={action.href} className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[15px] font-bold leading-snug">
                  {action.label}
                </span>
                <span
                  className={`block break-words text-sm leading-snug ${
                    active ? "" : "text-[var(--kg-muted)]"
                  }`}
                >
                  {action.description}
                </span>
              </span>
              <PendingSpinner pending={pending} />
            </Link>
          );
        })}
      </div>
    </NavSheet>
  );
}

export function ManagerNav({
  items,
  variant,
  unread = 0,
}: {
  items: ManagerNavLinkItem[];
  variant: "sidebar" | "bottom";
  unread?: number;
}) {
  const pathname = usePathname();
  const { pendingHref, startPending } = usePendingNav(pathname);
  const [sheet, setSheet] = useState<NavSheetKind | null>(null);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const quickButtonRef = useRef<HTMLButtonElement | null>(null);

  // Trocar de tela fecha a folha (ex.: navegação pelo alerta global).
  useEffect(() => {
    setSheet(null);
  }, [pathname]);

  const closeSheet = useCallback(() => {
    // Devolve o foco ao botão que abriu a folha.
    if (sheet === "more") moreButtonRef.current?.focus({ preventScroll: true });
    if (sheet === "quick") quickButtonRef.current?.focus({ preventScroll: true });
    setSheet(null);
  }, [sheet]);

  if (variant === "sidebar") {
    return (
      <nav className="min-w-0 flex-1 space-y-5 overflow-x-clip overflow-y-auto px-3 pb-4" aria-label="Painel do restaurante">
        <PendingBar pending={pendingHref !== null} />
        {groupNavItems(items).map((group) => (
          <section key={group.id} aria-labelledby={`nav-group-${group.id}`}>
            {/* Título discreto: herda o texto claro da sidebar escura
                fixa do layout (opacity, sem cor fixa nova). */}
            <h2
              id={`nav-group-${group.id}`}
              className="px-3.5 pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] opacity-60"
            >
              {group.title}
            </h2>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = isManagerNavActive(pathname, item.href);
                const pending = pendingHref === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={startPending(item.href)}
                    aria-current={active ? "page" : undefined}
                    aria-busy={pending || undefined}
                    className={`kg-nav-link ${active ? SIDEBAR_ACTIVE_CLASS : ""}`}
                  >
                    <NavIcon href={item.href} />
                    <span className="min-w-0 truncate">{item.label}</span>
                    {item.href === "/manager/orders" && <OrdersBadge />}
                    <PendingSpinner pending={pending} />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>
    );
  }

  // Barra inferior (celular): principais + Avisos ao alcance do
  // polegar. Até 4 telas cabem direto (garçom/cozinha/entregador,
  // sem botão central). Acima disso: Dashboard, Pedidos, botão
  // central de ação rápida, "Mais" (folha agrupada com todas) e
  // Avisos = 5 alvos legíveis em 360px. Pedidos é sempre uma das
  // principais, então o selo de pedidos nunca fica escondido
  // dentro de folha; a Cozinha sai da barra, mas segue no "Mais"
  // (Operação) e na ação rápida.
  const hasMore = items.length > 4;
  const primaryItems = hasMore
    ? ["/manager", "/manager/orders"]
        .map((href) => items.find((item) => item.href === href))
        .filter((item): item is ManagerNavLinkItem => item !== undefined)
    : items;
  const bottomItems = hasMore && primaryItems.length === 2 ? primaryItems : hasMore ? items.slice(0, 2) : items;
  const bottomHrefs = new Set(bottomItems.map((item) => item.href));
  const moreActive =
    hasMore &&
    items
      .filter((item) => !bottomHrefs.has(item.href))
      .some((item) => isManagerNavActive(pathname, item.href));
  const notificationsActive = isManagerNavActive(pathname, "/manager/notifications");
  const notificationsPending = pendingHref === "/manager/notifications";

  const renderBottomItem = (item: ManagerNavLinkItem) => {
    const active = isManagerNavActive(pathname, item.href);
    const pending = pendingHref === item.href;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={startPending(item.href)}
        aria-current={active ? "page" : undefined}
        aria-busy={pending || undefined}
        className={`kg-bottom-link ${active ? BOTTOM_ACTIVE_CLASS : ""}`}
      >
        <NavIcon href={item.href} className="h-6 w-6" />
        <span className="max-w-full truncate px-0.5">{item.label}</span>
        {item.href === "/manager/orders" && (
          <span data-orders-badge className="absolute right-1 top-1 hidden min-w-5 max-w-[calc(100%-0.5rem)] rounded-full bg-[var(--kg-danger)] px-1 py-0.5 text-center text-xs font-extrabold text-[var(--kg-on-danger)]" />
        )}
        <PendingSpinner pending={pending} className="absolute left-1 top-1 h-4 w-4" />
      </Link>
    );
  };

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] shadow-soft lg:hidden" style={{ background: "var(--kg-surface)", borderTop: "1px solid var(--kg-border)" }}
      aria-label="Ações principais"
    >
      <PendingBar pending={pendingHref !== null} />
      {/* px-1: respiro seguro para selo/foco não encostarem na borda. */}
      <div className="mx-auto flex max-w-lg px-1">
        {bottomItems.map(renderBottomItem)}
        {hasMore && (
          <button
            ref={quickButtonRef}
            type="button"
            onClick={() => setSheet("quick")}
            aria-haspopup="dialog"
            aria-expanded={sheet === "quick"}
            aria-label="Ações rápidas de operação"
            className="kg-bottom-link"
          >
            {/* Círculo elevado de 44px: o -mt compensa a altura para
                o rótulo alinhar com os vizinhos sem a barra crescer. */}
            <span
              aria-hidden="true"
              className="-mt-5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary)] text-[var(--kg-on-primary)] shadow-pop ring-4 ring-[var(--kg-surface)]"
            >
              <PlusIcon />
            </span>
            <span className="max-w-full truncate px-0.5">Ações</span>
          </button>
        )}
        {hasMore && (
          <button
            ref={moreButtonRef}
            type="button"
            onClick={() => setSheet("more")}
            aria-haspopup="dialog"
            aria-expanded={sheet === "more"}
            aria-current={moreActive ? "page" : undefined}
            aria-label="Mais telas do painel"
            className={`kg-bottom-link ${moreActive ? BOTTOM_ACTIVE_CLASS : ""}`}
          >
            <MoreIcon />
            <span className="max-w-full truncate px-0.5">Mais</span>
          </button>
        )}
        <Link
          href="/manager/notifications"
          onClick={startPending("/manager/notifications")}
          aria-current={notificationsActive ? "page" : undefined}
          aria-busy={notificationsPending || undefined}
          aria-label={`Avisos${unread > 0 ? `, ${unread} não lidos` : ""}`}
          className={`kg-bottom-link ${notificationsActive ? BOTTOM_ACTIVE_CLASS : ""}`}
        >
          <BellIcon className="h-6 w-6" />
          <span className="max-w-full truncate px-0.5">Avisos</span>
          {unread > 0 && <span className="absolute right-1 top-1 min-w-5 max-w-[calc(100%-0.5rem)] rounded-full bg-[var(--kg-danger)] px-1 py-0.5 text-center text-xs font-extrabold text-[var(--kg-on-danger)]">{unread}</span>}
          <PendingSpinner pending={notificationsPending} className="absolute left-1 top-1 h-4 w-4" />
        </Link>
      </div>
      {sheet === "more" && (
        <MoreSheet
          items={items}
          pathname={pathname}
          pendingHref={pendingHref}
          onNavigate={startPending}
          onClose={closeSheet}
        />
      )}
      {sheet === "quick" && (
        <QuickActionsSheet
          items={items}
          pathname={pathname}
          pendingHref={pendingHref}
          onNavigate={startPending}
          onClose={closeSheet}
        />
      )}
    </nav>
  );
}

/** Link de Avisos (rodapé da sidebar e topo compacto do celular). */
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
        className={`kg-nav-link ${active ? SIDEBAR_ACTIVE_CLASS : ""}`}
      >
        <BellIcon />
        <span className="min-w-0 truncate">Avisos</span>
        {unread > 0 && <span className="ml-auto shrink-0 rounded-full bg-[var(--kg-danger)] px-1.5 py-0.5 text-xs font-extrabold text-[var(--kg-on-danger)]">{unread}</span>}
        <PendingSpinner pending={pending} />
      </Link>
    );
  }

  // Topo do celular: compacto (ícone + texto curto), alvo de 44px.
  return (
    <Link
      href="/manager/notifications"
      onClick={startPending("/manager/notifications")}
      aria-current={active ? "page" : undefined}
      aria-busy={pending || undefined}
      aria-label={label}
      className={`relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-bold shadow-soft ${
        active ? "kg-status-ready" : "kg-btn-secondary"
      }`}
    >
      <BellIcon className="h-5 w-5" />
      Avisos
      {unread > 0 && <span className="shrink-0 rounded-full bg-[var(--kg-danger)] px-1.5 py-0.5 text-xs font-extrabold text-[var(--kg-on-danger)]">{unread}</span>}
      <PendingSpinner pending={pending} />
    </Link>
  );
}
