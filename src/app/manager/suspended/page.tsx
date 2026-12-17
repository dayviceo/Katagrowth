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
 *
 * Beco sem saída (auditoria comercial 2026-12-16, P1-10): não há
 * contato público da plataforma configurado no código (o Suporte do
 * painel fica dentro do Manager e tenant suspenso não chega lá —
 * linkar para ele viraria loop para esta página; EMAIL_FROM é só o
 * remetente dos convites, não caixa de suporte). Sem inventar
 * e-mail/WhatsApp: a tela dá o próximo passo em passos, diz o que
 * informar e oferece ação real clicável (voltar ao login para tentar
 * de novo após a regularização, ou sair e entrar com outra conta).
 */
export const dynamic = "force-dynamic";

export default async function ManagerSuspendedPage() {
  const manager = await getCurrentManager();
  const tenantName = manager?.tenant.name ?? null;

  return (
    <main className="relative min-h-dvh bg-[var(--kg-bg)]">
      <div className="relative mx-auto flex min-h-screen w-full max-w-md kg-rise flex-col justify-center px-5 py-6 sm:py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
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
          <span className="flex h-16 w-16 items-center justify-center kg-pop rounded-full bg-[var(--kg-status-new-bg)] text-[var(--kg-status-new-fg)] shadow-[var(--kg-shadow)] sm:h-20 sm:w-20" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-9 w-9" aria-hidden="true">
              <path d="M9 5v14M15 5v14" />
            </svg>
          </span>
          <h1 className="kg-title mt-5">Acesso temporariamente suspenso</h1>
          <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
            O painel está pausado por enquanto — seus dados continuam guardados.
          </p>
        </div>

        <Card className="kg-rise kg-rise-2 mt-7 border-[var(--kg-status-new-dot)] shadow-[var(--kg-shadow-lg)] sm:p-6">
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
            Se você acredita que isso é um engano, o caminho é este:
          </p>
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 text-base leading-relaxed text-[var(--kg-text)]">
            <li>
              Fale com a KataGrowth pelo canal em que você contratou ou já conversa com a
              plataforma, informando o nome do restaurante
              {tenantName ? (
                <>
                  {" "}
                  (<strong className="break-words">{tenantName}</strong>)
                </>
              ) : null}{" "}
              e o e-mail desta conta.
            </li>
            <li>Peça a regularização do acesso e aguarde a confirmação.</li>
            <li>
              Depois de regularizado, volte ao login e entre de novo — o acesso volta
              automaticamente e nenhum dado é apagado.
            </li>
          </ol>
        </Card>

        <div className="mt-6 flex flex-col gap-3">
          <Link
            href="/manager/login"
            className="kg-btn-primary inline-flex min-h-12 w-full items-center justify-center rounded-full px-5 py-3 text-center text-base font-bold transition-colors active:scale-[0.99]"
          >
            Voltar para o login e tentar de novo
          </Link>
          {manager && (
            <form action={signOutManager}>
              <Button type="submit" variant="secondary" className="min-h-12 w-full">
                Sair desta conta
              </Button>
            </form>
          )}
          <p className="text-center text-sm leading-relaxed text-[var(--kg-muted)]">
            Entrou com a conta errada? Saia desta conta e entre com o e-mail do restaurante certo.
          </p>
        </div>
      </div>
    </main>
  );
}
