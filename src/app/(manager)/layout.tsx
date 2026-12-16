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
import { ManagerNav, ManagerNotificationsLink } from "@/components/manager/ManagerNav";

/** Rotas do Manager nunca sao pre-renderizadas: dependem da sessao do membro. */
export const dynamic = "force-dynamic";

/**
 * Layout do FOOD MANAGER: portao de membro em TODAS as paginas do
 * grupo. Sidebar escura no desktop, chips + barra inferior no
 * celular, alerta global de pedido preservado.
 *
 * Sprint 2 Confianca P1 (Parte B): a navegacao virou Client
 * Component (ManagerNav, usePathname) porque este layout persiste
 * entre telas — o item ativo calculado aqui no servidor ficava
 * congelado na primeira tela. Permissao por funcao continua
 * decidida aqui (canAccessManagerPath + navForRole) e so os itens
 * visiveis descem para o cliente. O main perdeu o fade de entrada:
 * em tela de operacao (cozinha/pedidos) conteudo nao entra
 * desbotando — aparece direto, legivel no primeiro quadro.
 */
export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const manager = await requireManager();
  const pathname = headers().get("x-pathname") ?? "/manager";
  if (!canAccessManagerPath(manager.role, pathname)) {
    redirect(roleHomePath(manager.role));
  }
  const navItems = navForRole(manager.role).map((item) => ({ href: item.href, label: item.label }));
  const unread = await countUnreadNotifications(createSessionClient()).catch(() => 0);
  const shift = shiftState(manager.teamMember.schedule);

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
        <ManagerNav items={navItems} variant="sidebar" />
        <div className="space-y-2 border-t border-white/10 p-3">
          <ManagerNotificationsLink variant="sidebar" unread={unread} />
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
          <ManagerNotificationsLink variant="header" unread={unread} />
          <form action={signOutManager}>
            <button type="submit" className="inline-flex min-h-11 items-center rounded-full border border-ink-200 bg-white px-4 text-base font-bold text-ink-900 shadow-soft">
              Sair
            </button>
          </form>
        </div>
        {/* Navegacao completa rolavel no celular (barra inferior tem os principais) */}
        <ManagerNav items={navItems} variant="chips" />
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
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 lg:pb-10 lg:pt-8">{children}</main>
      </div>

      {/* Barra inferior (celular): acoes principais sempre ao alcance do polegar */}
      <ManagerNav items={navItems} variant="bottom" unread={unread} />

      {/* Convite discreto de instalacao (PWA), abaixo do alerta global. */}
      <InstallPrompt />

      {/* Pedido e prioridade em qualquer aba (dono incluido). */}
      <GlobalOrderAlert tenantId={manager.tenantId} role={manager.role} />
    </div>
  );
}
