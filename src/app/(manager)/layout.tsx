import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireManager } from "@/lib/auth/manager";
import { MEMBER_ROLE_LABELS, canAccessManagerPath, navForRole, roleHomePath } from "@/lib/auth/roles";
import { signOutManager } from "@/app/manager/login/actions";
import { createSessionClient } from "@/lib/supabase/server";
import { countUnreadNotifications } from "@/modules/notifications/service";
import { shiftState } from "@/modules/team/schedule";
import { Button } from "@/components/ui/button";
import { GlobalOrderAlert } from "@/modules/orders/components/GlobalOrderAlert";

/** Rotas do Manager nunca sao pre-renderizadas: dependem da sessao do membro. */
export const dynamic = "force-dynamic";

/**
 * Layout do FOOD MANAGER (Fase 4): o portao de membro vale para TODAS
 * as paginas deste grupo, exceto /manager/login (que fica fora do
 * grupo, em src/app/manager/login). O tenant exibido vem do vinculo
 * em tenant_members, nunca de parametro da URL.
 */
export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const manager = await requireManager();
  // Acesso por funcao: garcom/cozinha/entregador so veem suas telas
  // (validado aqui e nas actions, nao so escondendo o menu).
  const pathname = headers().get("x-pathname") ?? "/manager";
  if (!canAccessManagerPath(manager.role, pathname)) {
    redirect(roleHomePath(manager.role));
  }
  const nav = navForRole(manager.role);
  const unread = await countUnreadNotifications(createSessionClient()).catch(() => 0);
  const shift = shiftState(manager.teamMember.schedule);
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href={roleHomePath(manager.role)} className="text-lg font-bold">
            {manager.tenant.name}
          </Link>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="text-neutral-700 underline-offset-4 hover:underline">
                {item.label}
                {item.href === "/manager/orders" && (
                  <span
                    id="orders-nav-badge"
                    className="ml-1 hidden rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
                    aria-label="pedidos pendentes para voce"
                  />
                )}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <Link
              href="/manager/notifications"
              className="relative rounded-full border border-neutral-300 px-3 py-1 text-xs font-semibold"
              aria-label={`Avisos${unread > 0 ? `, ${unread} nao lidos` : ""}`}
            >
              Avisos
              {unread > 0 && (
                <span className="ml-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unread}
                </span>
              )}
            </Link>
            <span className="hidden text-xs text-neutral-500 sm:inline">
              {manager.name} · {MEMBER_ROLE_LABELS[manager.role]}
            </span>
            <form action={signOutManager}>
              <Button type="submit" variant="secondary" className="px-3 py-1 text-xs">
                Sair
              </Button>
            </form>
          </div>
        </div>
      </header>
      {(shift.state === "starting_soon" || shift.state === "in_shift") && shift.entry && (
        <div className="border-b border-amber-200 bg-amber-50">
          <p className="mx-auto max-w-6xl px-4 py-2 text-sm font-semibold text-amber-900">
            {shift.state === "in_shift"
              ? `Seu turno (${shift.entry.start}-${shift.entry.end}) ja comecou — fique disponivel na sua tela de trabalho.`
              : `Seu turno comeca em ${shift.minutesToStart} min (${shift.entry.start}-${shift.entry.end}).`}
          </p>
        </div>
      )}
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      {/* Pedido e prioridade em qualquer aba (dono incluido). */}
      <GlobalOrderAlert tenantId={manager.tenantId} role={manager.role} />
    </div>
  );
}
