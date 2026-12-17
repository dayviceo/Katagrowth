// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { redirect } from "next/navigation";
import { getManagerSessionState, validateManagerReturnTo } from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/env";
import { signInManager, switchManagerAccount } from "@/app/manager/login/actions";
import { resendConfirmation } from "@/app/manager/signup/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { friendlyFormError } from "@/lib/auth/form-error";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

const ERROR_MESSAGES: Record<string, string> = {
  config: "O painel ainda não está configurado neste ambiente. Avise o suporte da KataGrowth e tente mais tarde.",
  session: "Sua sessão terminou. Entre de novo para continuar de onde parou.",
  notenant: "Este e-mail ainda não está vinculado a nenhum restaurante. Peça ao dono para cadastrar você em Equipe com este mesmo e-mail e entre de novo — ou troque de conta, se entrou com o e-mail errado.",
  transient: "Não conseguimos confirmar seu acesso agora — parece uma falha temporária, não um problema com a sua conta. Tente de novo em alguns instantes.",
  auth: "E-mail ou senha inválidos.",
  invalid: "Preencha um e-mail válido e a senha.",
};

const PANEL_POINTS = [
  "Pedidos da mesa, delivery e retirada em tempo real",
  "Cozinha, garçons e entregadores com telas próprias",
  "Financeiro do dia sem planilha paralela",
];

/**
 * FOOD MANAGER — login do restaurante (Fase 4).
 * Porta do dono/equipe: painel escuro da marca ao lado do formulário
 * (no celular, faixa escura no topo) para reconhecer de relance que
 * aqui é o painel do restaurante, não a conta do cliente.
 * Supabase Auth (e-mail/senha). O acesso ao painel exige vínculo em
 * tenant_members (ver src/lib/auth/manager.ts). Cada causa de queda
 * tem mensagem própria (P0-3): sessão terminada, conta sem vínculo
 * (mostrando qual e-mail está logado, com trocar de conta) ou falha
 * temporária (com tentar de novo). O returnTo validado leva a pessoa
 * de volta à tela de onde caiu (ex.: Cozinha) depois de logar.
 */
export default async function ManagerLoginPage({
  searchParams,
}: {
  searchParams: { error?: string; message?: string; email?: string; returnTo?: string; next?: string };
}) {
  // next vem do retorno do Google (auth/callback); returnTo, do portão.
  const returnTo = validateManagerReturnTo(searchParams.returnTo ?? searchParams.next);
  const state = await getManagerSessionState();
  if (state.kind === "blocked") {
    // Sessão válida, mas o restaurante está suspenso/cancelado:
    // página própria explica o bloqueio (fora do grupo com layout,
    // para não entrar em loop com o portão do Manager).
    redirect("/manager/suspended");
  }
  if (state.kind === "ok") {
    redirect(returnTo ?? roleHomePath(state.manager.role));
  }
  // E-mail REALMENTE logado agora (não o parâmetro da URL): é ele que
  // a pessoa precisa conferir quando tem várias contas Google.
  const loggedEmail =
    state.kind === "no-tenant" ? state.email : state.kind === "transient" ? state.email : undefined;
  const stateError =
    state.kind === "no-tenant"
      ? "notenant"
      : state.kind === "transient"
        ? "transient"
        : state.kind === "config"
          ? "config"
          : null;
  const errorKey = stateError ?? searchParams.error;
  const errorMessage = errorKey
    ? (ERROR_MESSAGES[errorKey] ?? friendlyFormError(errorKey))
    : null;
  const configured = isSupabaseConfigured();

  return (
    <main className="min-h-dvh bg-[var(--kg-bg)] lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Identidade da porta: painel do restaurante */}
      <section className="kg-active relative overflow-hidden px-5 pb-5 pt-5 sm:pb-8 sm:pt-8 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <span aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-current opacity-10" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-20 hidden h-80 w-80 rounded-full border border-current opacity-10 lg:block" />
        <div className="kg-rise relative">
          <p className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
                <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
              </svg>
            </span>
            <span className="text-base font-extrabold tracking-tight">
              KataGrowth
            </span>
          </p>
          <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.24em] opacity-70 sm:mt-8 lg:mt-16">
            Painel do restaurante
          </p>
          <h1 className="mt-2 max-w-md text-2xl font-extrabold leading-[1.12] tracking-tight sm:mt-3 sm:text-4xl">
            Bem-vindo de volta à operação.
          </h1>
          <p className="mt-2 max-w-md text-base leading-relaxed opacity-80 sm:mt-3">
            Dono e equipe entram por aqui, cada um na tela da sua função.
          </p>
        </div>
        <ul className="kg-rise kg-rise-2 relative mt-8 hidden flex-col gap-3 lg:flex" aria-label="O que você encontra no painel">
          {PANEL_POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-base font-medium">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                  <path d="m5 13 4 4L19 7" />
                </svg>
              </span>
              {point}
            </li>
          ))}
        </ul>
      </section>

      {/* Formulário */}
      <section className="mx-auto flex w-full max-w-md kg-rise kg-rise-1 flex-col justify-center px-5 py-6 sm:py-10 lg:py-12">
        <h2 className="kg-title">Entrar</h2>
        <p className="mt-1.5 text-base leading-relaxed text-[var(--kg-muted)]">
          Use o e-mail cadastrado no restaurante.
        </p>

        {!configured && !errorMessage && (
          <div className="kg-alert-warn mt-6" role="alert">
            O painel ainda não está configurado neste ambiente. Avise o suporte da KataGrowth.
          </div>
        )}

        {errorMessage && (
          <div className="kg-alert-error mt-6" role="alert">
            <p>{errorMessage}</p>
            {loggedEmail && (
              <p className="mt-2">
                Conta logada agora: <strong className="break-all">{loggedEmail}</strong>
              </p>
            )}
            {(errorKey === "transient" || loggedEmail) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {errorKey === "transient" && (
                  <Link
                    href={returnTo ?? "/manager"}
                    className="kg-btn-primary inline-flex min-h-11 items-center rounded-full px-4 py-2 text-base font-bold transition-colors"
                  >
                    Tentar de novo
                  </Link>
                )}
                {loggedEmail && (
                  <form action={switchManagerAccount}>
                    {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
                    <Button type="submit" variant="secondary" className="min-h-11 text-base">
                      Trocar de conta
                    </Button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        <Card className="mt-6 shadow-[var(--kg-shadow-lg)] sm:p-6">
          <GoogleButton next={returnTo ?? "/manager"} />
          <p className="my-4 flex items-center gap-3 text-center text-sm font-medium text-[var(--kg-muted)]" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--kg-border)]" />
            ou entre com e-mail e senha
            <span className="h-px flex-1 bg-[var(--kg-border)]" />
          </p>
          <form action={signInManager} className="flex flex-col gap-4">
            {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
            <label className="kg-label">
              E-mail
              <Input name="email" type="email" required autoComplete="email" placeholder="você@restaurante.com.br" defaultValue={searchParams.email ?? loggedEmail ?? ""} />
            </label>
            <label className="kg-label">
              Senha
              <PasswordInput name="password"  required autoComplete="current-password" placeholder="Sua senha" />
            </label>
            <TurnstileWidget />
            <Button type="submit" disabled={!configured} className="min-h-12 w-full text-base">
              Entrar no painel
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-2 text-base">
              <Link href="/auth/forgot-password?next=/manager/login" className="inline-flex min-h-11 items-center font-semibold text-[var(--kg-text)] underline-offset-4 hover:text-[var(--kg-on-primary-soft)] hover:underline">
                Esqueci minha senha
              </Link>
              <span className="text-[var(--kg-muted)]">
                Funcionário novo?{" "}
                <Link href="/manager/signup" className="inline-flex min-h-11 items-center font-bold text-[var(--kg-on-primary-soft)] underline-offset-4 hover:underline">
                  Criar minha conta
                </Link>
              </span>
            </div>
          </form>
        </Card>

        {(searchParams.message === "confirm-email" || searchParams.message === "confirmation-resent") && (
          <Card className="mt-4 border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)]">
            <p className="text-base leading-relaxed text-[var(--kg-status-new-fg)]">
              {searchParams.message === "confirmation-resent"
                ? "Novo e-mail de confirmação enviado. Abra o link dele e depois entre aqui."
                : "Conta criada, mas falta confirmar o e-mail: abra o link que chegou na sua caixa de entrada (confira spam) e depois entre aqui com a sua senha."}
            </p>
            <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
              <input type="hidden" name="back" value="/manager/login" />
              <label className="kg-label">
                Não chegou? Reenviar para
                <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="você@email.com" />
              </label>
              <Button type="submit" variant="secondary" className="w-full">Reenviar e-mail de confirmação</Button>
              <p className="text-sm leading-relaxed text-[var(--kg-muted)]">
                O envio gratuito tem limite por hora: se aparecer aviso de limite, aguarde alguns minutos
                em vez de tentar várias vezes seguidas.
              </p>
            </form>
          </Card>
        )}
        {searchParams.message === "password-updated" && (
          <div className="kg-alert-ok mt-4" role="status">Senha atualizada. Entre com a senha nova.</div>
        )}

        <p className="mt-6 rounded-[var(--kg-radius-lg)] border border-[var(--kg-border)] bg-[var(--kg-surface)] px-4 py-3 shadow-[var(--kg-shadow)] text-sm leading-relaxed text-[var(--kg-muted)]">
          <strong className="text-[var(--kg-text)]">Primeiro acesso de funcionário:</strong> o dono cadastra
          seu nome, e-mail e função em Equipe e te manda o link do convite; você confirma seus
          dados, cria sua senha (ou entra com Google) e a tela da sua função abre sozinha.
        </p>
      </section>
    </main>
  );
}
