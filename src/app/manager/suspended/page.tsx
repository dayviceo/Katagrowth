// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { getCurrentManager } from "@/lib/auth/manager";
import { signOutManager } from "@/app/manager/login/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/**
 * FOOD MANAGER — acesso suspenso (auditoria gap 2).
 * Página FORA do grupo (manager) de propósito: o layout desse grupo
 * exige a sessão do membro e redireciona tenants suspensos/cancelados
 * para cá — dentro do grupo isso viraria loop de redirect.
 * Lê a sessão sem exigir acesso (getCurrentManager não redireciona)
 * apenas para mostrar o nome do restaurante, quando houver sessão.
 * Visual: pausa contida (âmbar), sem alarmismo — nenhum dado é apagado.
 */
export const dynamic = "force-dynamic";

export default async function ManagerSuspendedPage() {
  const manager = await getCurrentManager();
  const tenantName = manager?.tenant.name ?? null;

  return (
    <main className="relative min-h-screen bg-[var(--kg-surface-2)]">
      <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-6 sm:py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-[var(--kg-text)]">
            Kata<span className="text-[var(--kg-on-primary-soft)]">Growth</span>
          </span>
          <span className="ml-auto inline-flex shrink-0 whitespace-nowrap rounded-full bg-[var(--kg-status-new-bg)] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--kg-status-new-fg)]">
            Acesso pausado
          </span>
        </p>

        <div className="mt-6 flex flex-col items-center text-center sm:mt-10">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)] sm:h-20 sm:w-20" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-9 w-9 fill-current">
              <path d="M7 4h3.5v16H7V4Zm6.5 0H17v16h-3.5V4Z" />
            </svg>
          </span>
          <h1 className="kg-title mt-5">Acesso temporariamente suspenso</h1>
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            O painel está pausado por enquanto — seus dados continuam guardados.
          </p>
        </div>

        <Card className="mt-7 border-[var(--kg-status-new-dot)]">
          <p className="break-words text-base leading-relaxed text-[var(--kg-text)]">
            {tenantName ? (
              <>
                O acesso de <strong>{tenantName}</strong> ao painel está suspenso ou cancelado no
                momento, por isso o cardápio e as configurações não podem ser alterados.
              </>
            ) : (
              <>
                O acesso deste restaurante ao painel está suspenso ou cancelado no momento, por
                isso o cardápio e as configurações não podem ser alterados.
              </>
            )}
          </p>
          <p className="mt-3 text-base leading-relaxed text-[var(--kg-text)]">
            Se você acredita que isso é um engano, fale com o suporte da plataforma (KataGrowth)
            informando o nome do restaurante. Assim que a situação for regularizada, o acesso volta
            automaticamente — nenhum dado é apagado.
          </p>
        </Card>

        <div className="mt-6 flex flex-col gap-3">
          {manager && (
            <form action={signOutManager}>
              <Button type="submit" variant="secondary" className="min-h-12 w-full">
                Sair desta conta
              </Button>
            </form>
          )}
          <Link
            href="/manager/login"
            className="inline-flex min-h-11 items-center justify-center text-center text-base font-semibold text-[var(--kg-text)] underline-offset-4 hover:text-[var(--kg-on-primary-soft)] hover:underline"
          >
            Voltar para o login
          </Link>
        </div>
      </div>
    </main>
  );
}
