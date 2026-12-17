// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth/master";
import { isSupabaseConfigured } from "@/lib/env";
import { signIn } from "@/app/master/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

const ERROR_MESSAGES: Record<string, string> = {
  config: "A área do operador ainda não está configurada neste ambiente.",
  forbidden: "Acesso restrito ao operador da plataforma. Entre com a conta do operador.",
  auth: "E-mail ou senha inválidos.",
  invalid: "Preencha um e-mail válido e a senha.",
  turnstile: "Confirme que você não é um robô e tente de novo.",
  "rate-limit": "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.",
};

/**
 * DAYVI MASTER — login do operador (Fase 3).
 * Porta mais restrita da plataforma: tela inteira escura com acento
 * dourado e selo de acesso restrito — impossível confundir com o
 * login do restaurante ou do cliente.
 * Supabase Auth (e-mail/senha). Somente platform_admin passa do portão
 * (ver src/lib/auth/master.ts).
 */
export default async function MasterLoginPage({
  searchParams,
}: {
  searchParams: { error?: string; message?: string };
}) {
  const admin = await getCurrentAdmin();
  if (admin) {
    redirect("/master");
  }
  const errorMessage = searchParams.error ? ERROR_MESSAGES[searchParams.error] : null;
  const configured = isSupabaseConfigured();

  return (
    <main className="relative min-h-screen overflow-hidden bg-[var(--kg-bg)] text-[var(--kg-text)]">
      <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
        <div className="flex flex-col items-center text-center">
          <span className="kg-active flex h-16 w-16 items-center justify-center rounded-2xl" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-8 w-8 fill-current">
              <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm0 4.2 4.5 1.7V11c0 3.2-1.9 6-4.5 7.3C9.4 17 7.5 14.2 7.5 11V7.9L12 6.2Z" />
            </svg>
          </span>
          <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.28em] text-[var(--kg-on-primary-soft)]">
            KataGrowth · Operador
          </p>
          <h1 className="mt-2 text-[32px] font-extrabold leading-tight tracking-tight">
            Controle da plataforma
          </h1>
          <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-3.5 py-1.5 text-sm font-bold text-[var(--kg-text)]">
            <span className="h-2 w-2 rounded-full bg-[var(--kg-status-new-dot)]" aria-hidden="true" />
            Acesso restrito ao operador
          </p>
        </div>

        {!configured && (
          <div className="kg-alert-warn mt-7" role="alert">A área do operador ainda não está configurada neste ambiente.</div>
        )}

        {errorMessage && (
          <div className="kg-alert-error mt-7" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="kg-card mt-7 p-5 sm:p-6">
          <form action={signIn} className="flex flex-col gap-4">
            <label className="kg-label">
              E-mail do operador
              <Input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="operador@katagrowth.com.br"
                
              />
            </label>
            <label className="kg-label">
              Senha
              <PasswordInput
                name="password"
                
                required
                autoComplete="current-password"
                placeholder="Sua senha"
                
              />
            </label>
            <TurnstileWidget />
            <Button
              type="submit"
              disabled={!configured}
              className="min-h-12 w-full text-base"
            >
              Entrar na área do operador
            </Button>
            <p className="text-center text-base">
              <Link href="/auth/forgot-password?next=/master/login" className="inline-flex min-h-11 items-center font-semibold text-[var(--kg-text)] underline underline-offset-4">
                Esqueci minha senha
              </Link>
            </p>
          </form>
        </div>

        {searchParams.message === "password-updated" && (
          <div className="kg-alert-ok mt-4" role="status">
            Senha atualizada. Entre com a senha nova.
          </div>
        )}

        <p className="mt-7 break-words text-center text-sm leading-relaxed text-[var(--kg-muted)]">Primeiro acesso: a conta do operador precisa estar liberada pela equipe da plataforma antes de entrar.</p>
        <p className="mt-4 text-center text-sm text-[var(--kg-muted)]">
          Não é o operador?{" "}
          <Link href="/manager/login" className="inline-flex min-h-11 items-center font-semibold text-[var(--kg-text)] underline underline-offset-4">
            Entrar no painel do restaurante
          </Link>
        </p>
      </div>
    </main>
  );
}
