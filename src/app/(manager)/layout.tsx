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
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { SoundToggle } from "@/components/ui/sound-toggle";

/** Rotas do Manager nunca sao pre-renderizadas: dependem da sessão do membro. */
export const dynamic = "force-dynamic";

/**
 * Layout do FOOD MANAGER: portão de membro em TODAS as paginas do
 * grupo. Sidebar escura no desktop, cabecalho de uma linha + barra
 * inferior no celular, alerta global de pedido preservado.
 *
 * Sprint 2 Confianca P1 (Parte B): a navegacao virou Client
 * Component (ManagerNav, usePathname) porque este layout persiste
 * entre telas — o item ativo calculado aqui no servidor ficava
 * congelado na primeira tela. Permissao por função continua
 * decidida aqui (canAccessManagerPath + navForRole) e só os itens
 * visiveis descem para o cliente. O main perdeu o fade de entrada:
 * em tela de operação (cozinha/pedidos) conteudo não entra
 * desbotando — aparece direto, legível no primeiro quadro.
 *
 * Sprint UX/UI mobile (Parte A): topo do celular em uma linha
 * compacta (restaurante + Avisos + Sair, alvos de 44px), sem marca
 * nem e-mail ocupando tela (e-mail segue na sidebar do desktop e
 * no title/aria do nome) e sem chips de navegacao duplicando a
 * barra inferior — telas além das principais ficam no botão
 * "Mais" da barra (ManagerNav).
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
  const accountLabel = [manager.name, MEMBER_ROLE_LABELS[manager.role], manager.user.email]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="min-h-dvh overflow-x-clip" style={{ background: "var(--kg-bg)", color: "var(--kg-text)" }}>
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[var(--kg-border)] bg-[var(--kg-surface)] text-[var(--kg-text)] lg:flex">
        <div className="min-w-0 px-5 pb-4 pt-6">
          <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--kg-on-primary-soft)]">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--kg-primary)]" />
            KataGrowth
          </p>
          <Link href={roleHomePath(manager.role)} className="mt-1 flex min-h-11 min-w-0 items-center truncate text-xl font-extrabold tracking-tight">
            {manager.tenant.name}
          </Link>
          <p className="mt-0.5 truncate text-sm text-[var(--kg-muted)]">
            {manager.name} · {MEMBER_ROLE_LABELS[manager.role]}
          </p>
          {manager.user.email && (
            <p className="truncate text-xs text-[var(--kg-muted)]" title={manager.user.email}>
              {manager.user.email}
            </p>
          )}
        </div>
        <ManagerNav items={navItems} variant="sidebar" />
        <div className="space-y-2 border-t border-[var(--kg-border)] p-3">
          <div className="flex gap-2">
            <ThemeToggle className="min-w-0 flex-1 justify-center" />
            <SoundToggle className="min-w-0 flex-1 justify-center" />
          </div>
          <ManagerNotificationsLink variant="sidebar" unread={unread} />
          <form action={signOutManager}>
            <button type="submit" className="kg-nav-link w-full text-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
              </svg>
              Sair
            </button>
          </form>
        </div>
      </aside>

      {/* Topo (celular): uma linha — restaurante, Avisos e Sair. */}
      <header className="kg-glass sticky top-0 z-40 lg:hidden" style={{ borderBottom: "1px solid var(--kg-border)" }}>
        <div className="flex min-w-0 items-center gap-2 px-3 py-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
          <Link
            href={roleHomePath(manager.role)}
            title={accountLabel}
            aria-label={`${manager.tenant.name} — tela inicial. Conta: ${accountLabel}`}
            className="flex min-h-11 min-w-0 flex-1 items-center truncate text-base font-extrabold tracking-tight"
          >
            <span aria-hidden="true" className="mr-2 h-2 w-2 shrink-0 rounded-full bg-[var(--kg-primary)]" />
            <span className="min-w-0 truncate">{manager.tenant.name}</span>
          </Link>
          <ThemeToggle />
          <SoundToggle />
          <ManagerNotificationsLink variant="header" unread={unread} />
          <form action={signOutManager} className="shrink-0">
            <button
              type="submit"
              aria-label={`Sair da conta ${accountLabel}`}
              className="kg-btn-secondary inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-bold shadow-soft"
            >
              Sair
            </button>
          </form>
        </div>
      </header>

      <div className="min-w-0 lg:pl-64">
        {(shift.state === "starting_soon" || shift.state === "in_shift") && shift.entry && (
          <div className="border-b border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)]">
            <p className="mx-auto max-w-6xl break-words px-3 xl:max-w-7xl py-2.5 text-[15px] font-semibold leading-relaxed text-[var(--kg-status-new-fg)] sm:px-4 sm:text-base">
              {shift.state === "in_shift"
                ? `Seu turno (${shift.entry.start}–${shift.entry.end}) já começou — fique disponível na sua tela de trabalho.`
                : `Seu turno começa em ${shift.minutesToStart} min (${shift.entry.start}–${shift.entry.end}).`}
            </p>
          </div>
        )}
        {/* Ritmo mobile: respiro menor e fim da página livre da
            barra inferior + safe-area.
            Largura (auditoria comercial 2026-12-16): teto 1152px até
            lg e 1280px no xl — Cozinha/TV e listas aproveitam o
            desktop sem esticar formulários no tablet (768–1024 segue
            limitado pela tela/sidebar, sem rolagem horizontal). */}
        <main className="mx-auto w-full min-w-0 max-w-6xl px-3 xl:max-w-7xl pb-[calc(6rem+env(safe-area-inset-bottom))] pt-3 sm:px-4 sm:pt-5 lg:pb-10 lg:pt-8">
          {children}
        </main>
      </div>

      {/* Barra inferior (celular): principais + Mais (se houver) + Avisos. */}
      <ManagerNav items={navItems} variant="bottom" unread={unread} />

      {/* Convite discreto de instalacao (PWA), abaixo do alerta global. */}
      <InstallPrompt />

      {/* Pedido e prioridade em qualquer aba (dono incluido). */}
      <GlobalOrderAlert tenantId={manager.tenantId} role={manager.role} />
    </div>
  );
}
