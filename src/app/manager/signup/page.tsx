// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentManager } from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/env";
import { resendConfirmation, signUpManager } from "@/app/manager/signup/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { friendlyFormError } from "@/lib/auth/form-error";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

const STEPS = [
  "O dono cadastra você em Equipe com este e-mail",
  "Você cria sua conta aqui (a senha é só sua)",
  "Ao entrar, sua tela de trabalho abre sozinha",
];

/**
 * EQUIPE E OPERAÇÃO — criar conta do funcionário.
 * Porta da equipe: acento violeta (pessoas/funções) e os 3 passos do
 * primeiro acesso, para não confundir com o login do dono nem com a
 * conta do cliente. Use o MESMO e-mail que o dono cadastrou na tela
 * Equipe: ao entrar, o acesso à tela da sua função (garçom, cozinha,
 * entregador) ativa sozinho. A senha é sua; o dono não vê nem define.
 */
export default async function ManagerSignupPage({
  searchParams,
}: {
  searchParams: { error?: string; email?: string; message?: string };
}) {
  const manager = await getCurrentManager();
  if (manager) redirect(roleHomePath(manager.role));
  const configured = isSupabaseConfigured();

  return (
    <main className="relative min-h-dvh bg-[var(--kg-bg)]">
      <div className="relative mx-auto flex w-full max-w-md kg-rise flex-col justify-center px-5 py-6 sm:py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-[var(--kg-text)]">
            Kata<span className="text-[var(--kg-on-primary-soft)]">Growth</span>
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--kg-border-strong)] bg-[var(--kg-surface)] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--kg-text)]">
            Equipe
          </span>
        </p>

        <h1 className="kg-title mt-6">Criar minha conta</h1>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">
          Para funcionários do restaurante. Use o mesmo e-mail que o dono cadastrou na Equipe — ao
          entrar, sua tela de trabalho (garçom, cozinha ou entregas) abre sozinha.
        </p>

        {!configured && (
          <div className="kg-alert-warn mt-6" role="alert">O cadastro ainda não está liberado neste ambiente. Avise o suporte da KataGrowth.</div>
        )}
        {friendlyFormError(searchParams.error) && (
          <div id="form-erro" className="kg-alert-error mt-6" role="alert">{friendlyFormError(searchParams.error)}</div>
        )}

        <Card className="kg-rise kg-rise-2 mt-6 shadow-[var(--kg-shadow-lg)] sm:p-6">
          <GoogleButton next="/manager" label="Criar conta com Google" />
          <p className="my-4 flex items-center gap-3 text-center text-sm font-medium text-[var(--kg-muted)]" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--kg-border)]" />
            ou crie com e-mail e senha
            <span className="h-px flex-1 bg-[var(--kg-border)]" />
          </p>
          <form action={signUpManager} className="flex flex-col gap-4">
            <label className="kg-label">
              Seu nome
              <Input name="name" required autoComplete="name" placeholder="Ex.: Maria" maxLength={80} />
            </label>
            <label className="kg-label">
              E-mail (o mesmo do cadastro na Equipe)
              <Input name="email" type="email" required autoComplete="email" placeholder="você@email.com" defaultValue={searchParams.email ?? ""} />
            </label>
            <label className="kg-label">
              Crie sua senha (mínimo 8 caracteres)
              <PasswordInput name="password"  required autoComplete="new-password" placeholder="Sua senha" />
              <span className="kg-help">Sua senha é só sua: o dono não vê nem define.</span>
            </label>
            <TurnstileWidget />
            <Button type="submit" disabled={!configured} className="min-h-12 w-full text-base">
              Criar conta e entrar
            </Button>
            <p className="text-base text-[var(--kg-muted)]">
              Já tem conta?{" "}
              <Link href="/manager/login" className="inline-flex min-h-11 items-center font-bold text-[var(--kg-on-primary-soft)] underline-offset-4 hover:underline">
                Entrar
              </Link>
            </p>
          </form>
        </Card>

        <ol className="kg-rise kg-rise-3 mt-5 flex flex-col" aria-label="Como funciona o primeiro acesso">
          {STEPS.map((step, i) => (
            <li key={step} className="flex items-center gap-3 border-b border-[var(--kg-border)] py-2.5 text-base font-medium text-[var(--kg-text)] last:border-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full kg-active text-sm font-extrabold" aria-hidden="true">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <Card className="mt-4">
          <p className="text-base font-semibold text-[var(--kg-text)]">Já criou a conta e falta confirmar o e-mail?</p>
          <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="back" value="/manager/signup" />
            <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="você@email.com" aria-label="E-mail para reenviar a confirmação" />
            <Button type="submit" variant="secondary" className="w-full">Reenviar e-mail de confirmação</Button>
          </form>
          {searchParams.message === "confirmation-resent" && (
            <p className="mt-2 text-base font-semibold text-[var(--kg-on-primary-soft)]">Novo e-mail de confirmação enviado.</p>
          )}
        </Card>

        <p className="mt-6 text-sm leading-relaxed text-[var(--kg-muted)]">
          Se o dono ainda não cadastrou seu e-mail, a conta é criada mas o painel não abre até ele
          cadastrar você em Equipe com este mesmo e-mail. Depois é só entrar de novo.
        </p>
      </div>
    </main>
  );
}
