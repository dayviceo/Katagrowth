// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth/master";
import { isSupabaseConfigured } from "@/lib/env";
import { signIn } from "@/app/master/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ERROR_MESSAGES: Record<string, string> = {
  config: "Supabase não configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no ambiente.",
  forbidden: "Acesso restrito ao operador da plataforma (perfil platform_admin). Faça login com a conta do operador.",
  auth: "E-mail ou senha inválidos.",
  invalid: "Preencha um e-mail válido e a senha.",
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
    <main className="relative min-h-screen overflow-hidden bg-ink-950 text-white">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(560px 300px at 50% -12%, rgb(245 158 11 / .18), transparent 65%), radial-gradient(480px 260px at 100% 110%, rgb(34 163 95 / .14), transparent 60%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.1]"
        aria-hidden="true"
        style={{
          backgroundImage:
            "linear-gradient(rgb(255 255 255 / .5) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / .5) 1px, transparent 1px)",
          backgroundSize: "34px 34px",
          maskImage: "radial-gradient(560px 380px at 50% 0%, black, transparent 75%)",
          WebkitMaskImage: "radial-gradient(560px 380px at 50% 0%, black, transparent 75%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-[22px] border border-accent-500/40 bg-accent-500/10 text-accent-400" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-8 w-8 fill-current">
              <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm0 4.2 4.5 1.7V11c0 3.2-1.9 6-4.5 7.3C9.4 17 7.5 14.2 7.5 11V7.9L12 6.2Z" />
            </svg>
          </span>
          <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.28em] text-accent-400">
            KataGrowth · Master
          </p>
          <h1 className="mt-2 text-[32px] font-extrabold leading-tight tracking-tight">
            Controle da plataforma
          </h1>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-ink-100">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-400" aria-hidden="true" />
            Acesso restrito ao operador
          </p>
        </div>

        {!configured && (
          <div className="mt-7 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm font-medium text-amber-100" role="alert">
            Supabase não configurado neste ambiente. O login só funciona com
            as variáveis do projeto katagrowth-food definidas.
          </div>
        )}

        {errorMessage && (
          <div className="mt-7 rounded-2xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm font-medium text-red-100" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="mt-7 rounded-[28px] border border-white/10 bg-white/[0.04] p-6 shadow-pop backdrop-blur">
          <form action={signIn} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink-50">
              E-mail do operador
              <Input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="operador@katagrowth.com.br"
                className="border-white/15 bg-ink-900 text-white placeholder:text-ink-400 focus:border-accent-400 focus:ring-accent-400/30"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink-50">
              Senha
              <Input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Sua senha"
                className="border-white/15 bg-ink-900 text-white placeholder:text-ink-400 focus:border-accent-400 focus:ring-accent-400/30"
              />
            </label>
            <Button
              type="submit"
              disabled={!configured}
              className="min-h-12 w-full bg-gradient-to-b from-accent-400 to-accent-600 text-base text-ink-950 shadow-none hover:from-accent-400 hover:to-accent-500"
            >
              Entrar no Master
            </Button>
            <p className="text-center text-sm">
              <Link href="/auth/forgot-password?next=/master/login" className="font-semibold text-ink-100 underline-offset-4 hover:text-accent-400 hover:underline">
                Esqueci minha senha
              </Link>
            </p>
          </form>
        </div>

        {searchParams.message === "password-updated" && (
          <div className="mt-4 rounded-2xl border border-brand-400/30 bg-brand-400/10 px-4 py-3 text-sm font-medium text-brand-100" role="status">
            Senha atualizada. Entre com a senha nova.
          </div>
        )}

        <p className="mt-7 text-center text-xs leading-relaxed text-ink-300">
          Primeiro acesso: crie o usuário em Authentication no painel do
          Supabase e depois insira em public.profiles uma linha com o user_id
          dele e global_role = &apos;platform_admin&apos;. Sem esse perfil, o
          login não entra no Master.
        </p>
        <p className="mt-4 text-center text-xs text-ink-400">
          Não é o operador?{" "}
          <Link href="/manager/login" className="font-semibold text-ink-100 underline-offset-4 hover:underline">
            Login do restaurante
          </Link>
        </p>
      </div>
    </main>
  );
}
