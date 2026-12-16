// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentManager, isTenantBlocked } from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/env";
import { signInManager } from "@/app/manager/login/actions";
import { resendConfirmation } from "@/app/manager/signup/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Input } from "@/components/ui/input";

const ERROR_MESSAGES: Record<string, string> = {
  config: "Supabase não configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no ambiente.",
  notenant: "Este e-mail ainda não está vinculado a nenhum restaurante. Peça ao dono para cadastrar você em Equipe com este mesmo e-mail e entre de novo.",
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
 * tenant_members (ver src/lib/auth/manager.ts): sem vínculo, o login
 * até autentica, mas o portão devolve para cá com erro=notenant.
 */
export default async function ManagerLoginPage({
  searchParams,
}: {
  searchParams: { error?: string; message?: string; email?: string };
}) {
  const manager = await getCurrentManager();
  if (manager && isTenantBlocked(manager.tenant.status)) {
    // Sessão válida, mas o restaurante está suspenso/cancelado:
    // página própria explica o bloqueio (fora do grupo com layout,
    // para não entrar em loop com o portão do Manager).
    redirect("/manager/suspended");
  }
  if (manager) {
    redirect(roleHomePath(manager.role));
  }
  const errorMessage = searchParams.error
    ? (ERROR_MESSAGES[searchParams.error] ?? decodeURIComponent(searchParams.error))
    : null;
  const configured = isSupabaseConfigured();

  return (
    <main className="min-h-screen bg-cream-50 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Identidade da porta: painel do restaurante */}
      <section className="relative overflow-hidden bg-ink-950 px-5 pb-8 pt-8 text-white lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(520px 300px at 90% -10%, rgb(34 163 95 / .38), transparent 65%), radial-gradient(360px 220px at -10% 110%, rgb(245 158 11 / .12), transparent 60%)",
          }}
        />
        <div className="relative">
          <p className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
                <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
              </svg>
            </span>
            <span className="text-base font-extrabold tracking-tight">
              Kata<span className="text-brand-300">Growth</span>
            </span>
          </p>
          <p className="mt-8 text-xs font-extrabold uppercase tracking-[0.24em] text-brand-300 lg:mt-16">
            Painel do restaurante
          </p>
          <h1 className="mt-3 max-w-md text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-4xl">
            Bem-vindo de volta à operação.
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-100/80">
            Dono e equipe entram por aqui. Cada pessoa cai direto na tela da sua função.
          </p>
        </div>
        <ul className="relative mt-8 hidden flex-col gap-3 lg:flex" aria-label="O que você encontra no painel">
          {PANEL_POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-sm font-medium text-ink-50">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500/25 text-brand-300" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                  <path d="m5 13 4 4L19 7" />
                </svg>
              </span>
              {point}
            </li>
          ))}
        </ul>
      </section>

      {/* Formulário */}
      <section className="mx-auto flex w-full max-w-md animate-fade-up flex-col justify-center px-5 py-10 lg:py-12">
        <h2 className="kg-title">Entrar</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
          Use o e-mail cadastrado no restaurante.
        </p>

        {!configured && (
          <Card className="mt-6 border-amber-200 bg-amber-50">
            <p className="text-sm text-amber-900">
              Supabase não configurado neste ambiente. O login só funciona com
              as variáveis do projeto katagrowth-food definidas.
            </p>
          </Card>
        )}

        {errorMessage && (
          <div className="kg-alert-error mt-6" role="alert">{errorMessage}</div>
        )}

        <Card className="mt-6">
          <GoogleButton next="/manager" />
          <p className="my-4 flex items-center gap-3 text-center text-xs text-ink-500" aria-hidden="true">
            <span className="h-px flex-1 bg-ink-100" />
            ou entre com e-mail e senha
            <span className="h-px flex-1 bg-ink-100" />
          </p>
          <form action={signInManager} className="flex flex-col gap-4">
            <label className="kg-label">
              E-mail
              <Input name="email" type="email" required autoComplete="email" placeholder="voce@restaurante.com.br" defaultValue={searchParams.email ?? ""} />
            </label>
            <label className="kg-label">
              Senha
              <Input name="password" type="password" required autoComplete="current-password" placeholder="Sua senha" />
            </label>
            <Button type="submit" disabled={!configured} className="min-h-12 w-full text-base">
              Entrar no painel
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <Link href="/auth/forgot-password?next=/manager/login" className="font-semibold text-ink-700 underline-offset-4 hover:text-brand-700 hover:underline">
                Esqueci minha senha
              </Link>
              <span className="text-ink-600">
                Funcionário novo?{" "}
                <Link href="/manager/signup" className="font-bold text-brand-700 underline-offset-4 hover:underline">
                  Criar minha conta
                </Link>
              </span>
            </div>
          </form>
        </Card>

        {(searchParams.message === "confirm-email" || searchParams.message === "confirmation-resent") && (
          <Card className="mt-4 border-amber-200 bg-amber-50">
            <p className="text-sm text-amber-900">
              {searchParams.message === "confirmation-resent"
                ? "Novo e-mail de confirmação enviado. Abra o link dele e depois entre aqui."
                : "Conta criada, mas falta confirmar o e-mail: abra o link que chegou na sua caixa de entrada (confira spam) e depois entre aqui com a sua senha."}
            </p>
            <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
              <input type="hidden" name="back" value="/manager/login" />
              <label className="kg-label">
                Não chegou? Reenviar para
                <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" />
              </label>
              <Button type="submit" variant="secondary">Reenviar e-mail de confirmação</Button>
              <p className="text-xs text-ink-500">
                O envio gratuito tem limite por hora: se aparecer aviso de limite, aguarde alguns minutos
                em vez de tentar várias vezes seguidas.
              </p>
            </form>
          </Card>
        )}
        {searchParams.message === "password-updated" && (
          <div className="kg-alert-ok mt-4" role="status">Senha atualizada. Entre com a senha nova.</div>
        )}

        <p className="mt-6 rounded-2xl bg-cream-100/80 px-4 py-3 text-xs leading-relaxed text-ink-600">
          <strong className="text-ink-800">Primeiro acesso de funcionário:</strong> o dono cadastra
          seu nome, e-mail e função em Equipe e te manda o link do convite; você confirma seus
          dados, cria sua senha (ou entra com Google) e a tela da sua função abre sozinha.
        </p>
      </section>
    </main>
  );
}
