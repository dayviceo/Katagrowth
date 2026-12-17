// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";
export const dynamic = "force-dynamic";

import Link from "next/link";
import { signUpCustomer } from "@/app/cliente/actions";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { friendlyFormError } from "@/lib/auth/form-error";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

const PERKS = [
  "Nome, telefone e endereço já preenchidos no próximo pedido",
  "Checkout mais rápido, sem digitar tudo de novo",
];

/**
 * Cadastro opcional do cliente (convidado continua pedindo igual).
 * Mesmo visual neutro do login do cliente, com os benefícios
 * reais da conta e o caminho de convidado sempre visível.
 */
export default function CustomerSignupPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string; email?: string };
}) {
  // Mesmo retorno validado do login do cliente: cardápio com
  // ?mesa=&qr= passa; redirect externo (//, barra invertida) não.
  const rawNext = searchParams.next ?? "";
  const next =
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.includes("\\") &&
    !/[\u0000-\u0020\u007f]/.test(rawNext)
      ? rawNext.slice(0, 500)
      : "/";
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
            <path d="M12 21s-7.5-4.6-9.7-9A5.4 5.4 0 0 1 12 6.2 5.4 5.4 0 0 1 21.7 12C19.5 16.4 12 21 12 21Z" />
          </svg>
        </span>
        <h1 className="kg-title mt-6 sm:mt-4">Criar sua conta</h1>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
          Opcional: pré-preenche o checkout. Convidado pede igual, sem conta.
        </p>

        {friendlyFormError(searchParams.error) && (
          <div id="form-erro" className="kg-alert-error mt-6" role="alert">{friendlyFormError(searchParams.error)}</div>
        )}

        <Card className="kg-rise kg-rise-2 mt-6 shadow-[var(--kg-shadow-lg)] sm:p-6">
          <GoogleButton next={next} label="Criar conta com Google" />
          <p className="my-4 flex items-center gap-3 text-center text-sm text-[var(--kg-muted)]" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--kg-border)]" />
            ou crie com e-mail e senha
            <span className="h-px flex-1 bg-[var(--kg-border)]" />
          </p>
          <form action={signUpCustomer} className="flex flex-col gap-4">
            <input type="hidden" name="next" value={next} />
            <label className="kg-label">
              Seu nome
              <Input name="name" required autoComplete="name" placeholder="Ex.: Maria" maxLength={80} />
            </label>
            <label className="kg-label">
              E-mail
              <Input name="email" type="email" required autoComplete="email" defaultValue={searchParams.email ?? ""} placeholder="você@email.com" />
            </label>
            <label className="kg-label">
              Crie sua senha (mínimo 8 caracteres)
              <PasswordInput name="password"  required autoComplete="new-password" placeholder="Sua senha" />
            </label>
            <TurnstileWidget />
            <Button
              type="submit"
              className="min-h-12 w-full text-base"
            >
              Criar conta
            </Button>
            <p className="text-center text-base text-[var(--kg-muted)]">
              Já tem conta?{" "}
              <Link href={`/cliente/login?next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">
                Entrar
              </Link>
            </p>
          </form>
        </Card>

        <ul className="mt-5 flex flex-col gap-2" aria-label="Benefícios da conta">
          {PERKS.map((perk) => (
            <li key={perk} className="flex items-start gap-2.5 text-base font-medium text-[var(--kg-text)]">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary-soft)] text-[var(--kg-on-primary-soft)]" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                  <path d="m5 13 4 4L19 7" />
                </svg>
              </span>
              {perk}
            </li>
          ))}
        </ul>

        <Link
          href={next}
          className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-dashed border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-5 text-center text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)]"
        >
          Continuar como convidado — pedir sem conta
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true"><path d="M4 12h15m-6-7 7 7-7 7" /></svg>
        </Link>
      </div>
    </main>
  );
}
