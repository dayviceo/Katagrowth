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
      <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-ink-900 text-white" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-8 w-8 fill-current">
              <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm0 4.2 4.5 1.7V11c0 3.2-1.9 6-4.5 7.3C9.4 17 7.5 14.2 7.5 11V7.9L12 6.2Z" />
            </svg>
          </span>
          <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.28em] text-brand-300">
            KataGrowth · Master
          </p>
          <h1 className="mt-2 text-[32px] font-extrabold leading-tight tracking-tight">
            Controle da plataforma
          </h1>
          <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-white/20 bg-ink-900 px-3.5 py-1.5 text-sm font-bold text-ink-100">
            <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
            Acesso restrito ao operador
          </p>
        </div>

        {!configured && (
          <div className="mt-7 rounded-2xl border border-amber-400 bg-ink-900 px-4 py-3 text-base font-medium text-amber-100" role="alert">
            Supabase não configurado neste ambiente. O login só funciona com
            as variáveis do projeto katagrowth-food definidas.
          </div>
        )}

        {errorMessage && (
          <div className="mt-7 rounded-2xl border border-red-400 bg-ink-900 px-4 py-3 text-base font-medium text-red-100" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="mt-7 rounded-2xl border border-white/15 bg-ink-900 p-5 sm:p-6">
          <form action={signIn} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-base font-semibold text-white">
              E-mail do operador
              <Input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="operador@katagrowth.com.br"
                className="border-ink-600 bg-ink-950 text-white placeholder:text-ink-300 focus:border-brand-400 focus:ring-brand-400/40"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-base font-semibold text-white">
              Senha
              <Input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Sua senha"
                className="border-ink-600 bg-ink-950 text-white placeholder:text-ink-300 focus:border-brand-400 focus:ring-brand-400/40"
              />
            </label>
            <Button
              type="submit"
              disabled={!configured}
              className="min-h-12 w-full bg-brand-600 bg-none text-base text-white shadow-none hover:bg-brand-700"
            >
              Entrar no Master
            </Button>
            <p className="text-center text-base">
              <Link href="/auth/forgot-password?next=/master/login" className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4">
                Esqueci minha senha
              </Link>
            </p>
          </form>
        </div>

        {searchParams.message === "password-updated" && (
          <div className="mt-4 rounded-2xl border border-brand-400 bg-ink-900 px-4 py-3 text-base font-medium text-brand-100" role="status">
            Senha atualizada. Entre com a senha nova.
          </div>
        )}

        <p className="mt-7 break-words text-center text-sm leading-relaxed text-ink-200">
          Primeiro acesso: crie o usuário em Authentication no painel do
          Supabase e depois insira em public.profiles uma linha com o user_id
          dele e global_role = &apos;platform_admin&apos;. Sem esse perfil, o
          login não entra no Master.
        </p>
        <p className="mt-4 text-center text-sm text-ink-200">
          Não é o operador?{" "}
          <Link href="/manager/login" className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4">
            Login do restaurante
          </Link>
        </p>
      </div>
    </main>
  );
}
