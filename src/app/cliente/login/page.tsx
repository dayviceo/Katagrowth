// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";
export const dynamic = "force-dynamic";

import Link from "next/link";
import { signInCustomer } from "@/app/cliente/actions";
import { resendConfirmation } from "@/app/manager/signup/actions";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { friendlyFormError } from "@/lib/auth/form-error";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

/**
 * Login opcional do cliente. Convidado pede sem conta, igual.
 * Visual neutro e legível, com o caminho de convidado sempre
 * visível — nunca um beco sem saída.
 *
 * Auditoria comercial 2026-12-16 (P1-10): "Esqueci minha senha" liga
 * no fluxo existente /auth/forgot-password levando o retorno
 * (/cliente/login?next=cardápio com mesa/QR) — sanitizePostResetPath
 * preserva esse next interno e o cliente volta para a mesa depois de
 * trocar a senha. O `next` daqui é validado como no callback do
 * Google (sem //, barra invertida nem controle), então o retorno ao
 * cardápio com ?mesa=&qr= passa e redirect externo não.
 */
export default function CustomerLoginPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string; message?: string; email?: string };
}) {
  const rawNext = searchParams.next ?? "";
  const next =
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.includes("\\") &&
    !/[\u0000-\u0020\u007f]/.test(rawNext)
      ? rawNext.slice(0, 500)
      : "/";
  const forgotHref = `/auth/forgot-password?next=${encodeURIComponent(
    `/cliente/login?next=${encodeURIComponent(next)}`,
  )}`;
  return (
    <main className="min-h-dvh bg-[var(--kg-bg)]">
      <div className="mx-auto flex min-h-screen w-full max-w-md kg-rise flex-col justify-center px-5 py-6 sm:py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-[var(--kg-text)]">
            Kata<span className="text-[var(--kg-on-primary-soft)]">Growth</span>
          </span>
          <span className="ml-auto inline-flex rounded-full border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--kg-text)]">
            Cliente
          </span>
        </p>

        <span className="mt-6 hidden h-14 w-14 items-center justify-center rounded-2xl kg-active kg-pop shadow-[var(--kg-shadow)] sm:mt-9 sm:flex" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current">
            <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4 0-7.5 2-8.5 5.5a1 1 0 0 0 1 1.5h15a1 1 0 0 0 1-1.5C19.5 16 16 14 12 14Z" />
          </svg>
        </span>
        <h1 className="kg-title mt-6 sm:mt-4">Que bom te ver de novo</h1>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
          Conta opcional: pré-preenche seus dados no próximo pedido. Convidado pede igual.
        </p>

        {friendlyFormError(searchParams.error) && (
          <div id="form-erro" className="kg-alert-error mt-6" role="alert">{friendlyFormError(searchParams.error)}</div>
        )}
        {searchParams.message === "password-updated" && (
          <div className="kg-alert-ok mt-6" role="status">
            Senha nova salva. Entre com ela para continuar — você volta para onde estava.
          </div>
        )}
        {(searchParams.message === "confirm-email" || searchParams.message === "confirmation-resent") && (
          <Card className="mt-6 border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)]">
            <p className="text-base leading-relaxed text-[var(--kg-status-new-fg)]">
              {searchParams.message === "confirmation-resent"
                ? "Novo e-mail de confirmação enviado. Abra o link dele e depois entre aqui."
                : "Conta criada, mas falta confirmar o e-mail: abra o link da sua caixa de entrada (confira spam) e depois entre aqui."}
            </p>
            <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
              <input type="hidden" name="back" value="/cliente/login" />
              <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="você@email.com" aria-label="E-mail para reenviar a confirmação" />
              <Button type="submit" variant="secondary" className="w-full">Reenviar e-mail de confirmação</Button>
            </form>
          </Card>
        )}

        <Card className="kg-rise kg-rise-2 mt-6 shadow-[var(--kg-shadow-lg)] sm:p-6">
          <GoogleButton next={next} />
          <p className="my-4 flex items-center gap-3 text-center text-sm text-[var(--kg-muted)]" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--kg-border)]" />
            ou entre com e-mail e senha
            <span className="h-px flex-1 bg-[var(--kg-border)]" />
          </p>
          <form action={signInCustomer} className="flex flex-col gap-4">
            <input type="hidden" name="next" value={next} />
            <label className="kg-label">
              E-mail
              <Input name="email" type="email" required autoComplete="email" defaultValue={searchParams.email ?? ""} placeholder="você@email.com" />
            </label>
            <label className="kg-label">
              Senha
              <PasswordInput name="password"  required autoComplete="current-password" placeholder="Sua senha" />
            </label>
            <p className="-mt-2 text-right">
              <Link
                href={forgotHref}
                className="inline-flex min-h-11 items-center font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4"
              >
                Esqueci minha senha
              </Link>
            </p>
            <TurnstileWidget />
            <Button
              type="submit"
              className="min-h-12 w-full text-base"
            >
              Entrar
            </Button>
            <p className="text-center text-base text-[var(--kg-muted)]">
              Ainda não tem conta?{" "}
              <Link href={`/cliente/cadastro?next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">
                Criar conta
              </Link>
            </p>
          </form>
        </Card>

        <Link
          href={next}
          className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-dashed border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-5 text-center text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)]"
        >
          Continuar como convidado — pedir sem conta
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true"><path d="M4 12h15m-6-7 7 7-7 7" /></svg>
        </Link>
        <p className="mt-3 text-center text-sm text-[var(--kg-muted)]">
          Sem conta, o pedido funciona igual: só pedimos seus dados na hora de enviar.
        </p>
      </div>
    </main>
  );
}
