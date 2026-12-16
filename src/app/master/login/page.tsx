// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";

import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth/master";
import { isSupabaseConfigured } from "@/lib/env";
import { signIn } from "@/app/master/login/actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ERROR_MESSAGES: Record<string, string> = {
  config: "Supabase nao configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no ambiente.",
  forbidden: "Acesso restrito ao operador da plataforma (perfil platform_admin). Faca login com a conta do operador.",
  auth: "E-mail ou senha invalidos.",
  invalid: "Preencha um e-mail valido e a senha.",
};

/**
 * DAYVI MASTER - login do operador (Fase 3).
 * Supabase Auth (e-mail/senha). Somente platform_admin passa do portao
 * (ver src/lib/auth/master.ts). Nenhum usuario platform_admin existe
 * ainda no banco: criar o usuario no painel do Supabase (Authentication)
 * e inserir a linha em profiles com global_role = 'platform_admin'
 * (ver docs/fase-3-relatorio-abertura.md).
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
    <main className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
      <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-brand-600">KataGrowth</p>
      <h1 className="kg-title">DAYVI MASTER</h1>
      <p className="mt-2 text-sm text-ink-600">Login do operador da plataforma.</p>

      {!configured && (
        <Card className="mt-6 border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">
            Supabase nao configurado neste ambiente. O login so funciona com
            as variaveis do projeto katagrowth-food definidas.
          </p>
        </Card>
      )}

      {errorMessage && (
        <Card className="mt-6 border-red-200 bg-red-50">
          <p className="text-sm text-red-900">{errorMessage}</p>
        </Card>
      )}

      <Card className="mt-6">
        <form action={signIn} className="flex flex-col gap-4">
          <label className="kg-label">
            E-mail
            <Input name="email" type="email" required autoComplete="email" placeholder="operador@katagrowth.com.br" />
          </label>
          <label className="kg-label">
            Senha
            <Input name="password" type="password" required autoComplete="current-password" placeholder="Sua senha" />
          </label>
          <Button type="submit" disabled={!configured}>
            Entrar
          </Button>
          <p className="text-sm">
            <Link href="/auth/forgot-password?next=/master/login" className="text-ink-700 underline underline-offset-4">
              Esqueci minha senha
            </Link>
          </p>
        </form>
      </Card>

      {searchParams.message === "password-updated" && (
        <Card className="mt-4 border-brand-200 bg-brand-50">
          <p className="text-sm text-brand-900">Senha atualizada. Entra com a senha nova.</p>
        </Card>
      )}

      <p className="mt-6 text-xs leading-relaxed text-ink-500">
        Primeiro acesso: crie o usuario em Authentication no painel do
        Supabase e depois insira em public.profiles uma linha com o user_id
        dele e global_role = &apos;platform_admin&apos;. Sem esse perfil, o
        login nao entra no Master.
      </p>
    </main>
  );
}
