import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/manager";
import { MEMBER_ROLE_LABELS, canAccessManagerPath, navForRole, roleHomePath } from "@/lib/auth/roles";
import { signOutManager } from "@/app/manager/login/actions";
import { createSessionClient } from "@/lib/supabase/server";
import { countUnreadNotifications } from "@/modules/notifications/service";
import { shiftState } from "@/modules/team/schedule";
import { GlobalOrderAlert } from "@/modules/orders/components/GlobalOrderAlert";
import { InstallPrompt } from "@/modules/pwa/InstallPrompt";

/** Rotas do Manager nunca sao pre-renderizadas: dependem da sessao do membro. */
export const dynamic = "force-dynamic";

/** Icones de navegacao (SVG inline, sem dependencia nova). */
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

function OrdersBadge() {
  return (
    <span
      data-orders-badge
      className="ml-auto hidden min-w-5 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-xs font-extrabold text-white"
      aria-label="pedidos pendentes para você"
    />
  );
}

/**
 * Layout do FOOD MANAGER: portao de membro em TODAS as paginas do
 * grupo. Retrabalho UX/UI 2026-12-16: sidebar escura no desktop,
 * barra inferior no celular, alerta global de pedido preservado.
 */
export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const manager = await requireManager();
  const pathname = headers().get("x-pathname") ?? "/manager";
  if (!canAccessManagerPath(manager.role, pathname)) {
    redirect(roleHomePath(manager.role));
  }
  const nav = navForRole(manager.role);
  const unread = await countUnreadNotifications(createSessionClient()).catch(() => 0);
  const shift = shiftState(manager.teamMember.schedule);
  const isActive = (href: string) => pathname === href || (href !== "/manager" && pathname.startsWith(`${href}/`));
  const bottomNav = nav.slice(0, 4);

  return (
    <div className="min-h-screen bg-cream-100">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-ink-950 text-white lg:flex">
        <div className="px-5 pb-4 pt-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-brand-300">KataGrowth</p>
          <Link href={roleHomePath(manager.role)} className="mt-1 flex min-h-11 items-center truncate text-xl font-extrabold tracking-tight">
            {manager.tenant.name}
          </Link>
          <p className="mt-0.5 truncate text-sm text-ink-100">
            {manager.name} · {MEMBER_ROLE_LABELS[manager.role]}
          </p>
          {manager.user.email && (
            <p className="truncate text-xs text-ink-100" title={manager.user.email}>
              {manager.user.email}
            </p>
          )}
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Painel do restaurante">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`kg-nav-link ${isActive(item.href) ? "bg-brand-600 text-white hover:bg-brand-600" : ""}`}
            >
              <NavIcon href={item.href} />
              <span className="truncate">{item.label}</span>
              {item.href === "/manager/orders" && <OrdersBadge />}
            </Link>
          ))}
        </nav>
        <div className="space-y-2 border-t border-white/10 p-3">
          <Link href="/manager/notifications" className="kg-nav-link" aria-label={`Avisos${unread > 0 ? `, ${unread} não lidos` : ""}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5 shrink-0" aria-hidden="true">
              <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20a2 2 0 0 0 4 0" />
            </svg>
            Avisos
            {unread > 0 && <span className="ml-auto rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-extrabold">{unread}</span>}
          </Link>
          <form action={signOutManager}>
            <button type="submit" className="kg-nav-link w-full text-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5 shrink-0" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
              </svg>
              Sair
            </button>
          </form>
        </div>
      </aside>

      {/* Topo (celular) */}
      <header className="sticky top-0 z-40 border-b border-ink-100 bg-cream-50/95 backdrop-blur lg:hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-brand-600">KataGrowth</p>
            <Link href={roleHomePath(manager.role)} className="flex min-h-11 items-center truncate text-lg font-extrabold tracking-tight text-ink-950">
              {manager.tenant.name}
            </Link>
            {manager.user.email && (
              <p className="truncate text-xs text-ink-600" title={manager.user.email}>
                {manager.user.email}
              </p>
            )}
          </div>
          <Link
            href="/manager/notifications"
            className="relative inline-flex min-h-11 items-center rounded-full border border-ink-200 bg-white px-4 text-base font-bold text-ink-900 shadow-soft"
            aria-label={`Avisos${unread > 0 ? `, ${unread} não lidos` : ""}`}
          >
            Avisos
            {unread > 0 && <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-extrabold text-white">{unread}</span>}
          </Link>
          <form action={signOutManager}>
            <button type="submit" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 bg-white px-4 text-base font-bold text-ink-900 shadow-soft">
              Sair
            </button>
          </form>
        </div>
        {/* Navegacao completa rolavel no celular (barra inferior tem os principais) */}
        <nav className="flex gap-1.5 overflow-x-auto px-4 pb-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Painel do restaurante">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`kg-chip shrink-0 ${isActive(item.href) ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-700"}`}
            >
              {item.label}
              {item.href === "/manager/orders" && <OrdersBadge />}
            </Link>
          ))}
        </nav>
      </header>

      <div className="lg:pl-64">
        {(shift.state === "starting_soon" || shift.state === "in_shift") && shift.entry && (
          <div className="border-b border-amber-200 bg-amber-50">
            <p className="mx-auto max-w-6xl px-4 py-2.5 text-base font-semibold text-amber-950">
              {shift.state === "in_shift"
                ? `Seu turno (${shift.entry.start}–${shift.entry.end}) já começou — fique disponível na sua tela de trabalho.`
                : `Seu turno começa em ${shift.minutesToStart} min (${shift.entry.start}–${shift.entry.end}).`}
            </p>
          </div>
        )}
        <main className="mx-auto max-w-6xl animate-fade-up px-4 pb-28 pt-5 lg:pb-10 lg:pt-8">{children}</main>
      </div>

      {/* Barra inferior (celular): acoes principais sempre ao alcance do polegar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-soft lg:hidden" aria-label="Ações principais">
        <div className="mx-auto flex max-w-lg">
          {bottomNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`kg-bottom-link ${isActive(item.href) ? "text-brand-700" : ""}`}
            >
              <NavIcon href={item.href} className="h-6 w-6" />
              <span className="max-w-full truncate">{item.label}</span>
              {item.href === "/manager/orders" && (
                <span data-orders-badge className="absolute right-2 top-1.5 hidden min-w-5 rounded-full bg-red-600 px-1 py-0.5 text-center text-xs font-extrabold text-white" />
              )}
            </Link>
          ))}
          <Link href="/manager/notifications" className={`kg-bottom-link ${pathname === "/manager/notifications" ? "text-brand-700" : ""}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-6 w-6" aria-hidden="true">
              <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20a2 2 0 0 0 4 0" />
            </svg>
            Avisos
            {unread > 0 && <span className="absolute right-2 top-1.5 min-w-5 rounded-full bg-red-600 px-1 py-0.5 text-center text-xs font-extrabold text-white">{unread}</span>}
          </Link>
        </div>
      </nav>

      {/* Convite discreto de instalacao (PWA), abaixo do alerta global. */}
      <InstallPrompt />

      {/* Pedido e prioridade em qualquer aba (dono incluido). */}
      <GlobalOrderAlert tenantId={manager.tenantId} role={manager.role} />
    </div>
  );
}
