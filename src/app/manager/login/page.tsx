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
  config: "Supabase nao configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no ambiente.",
  notenant: "Este e-mail ainda nao esta vinculado a nenhum restaurante. Peca ao dono para cadastrar voce em Equipe com este mesmo e-mail e entre de novo.",
  auth: "E-mail ou senha invalidos.",
  invalid: "Preencha um e-mail valido e a senha.",
};

/**
 * FOOD MANAGER - login do restaurante (Fase 4).
 * Supabase Auth (e-mail/senha). O acesso ao painel exige vinculo em
 * tenant_members (ver src/lib/auth/manager.ts): sem vinculo, o login
 * ate autentica, mas o portao devolve para ca com erro=notenant.
 * O usuario precisa existir em Authentication e ter uma linha em
 * tenant_members. Funcionario se cadastra em /manager/signup com o
 * e-mail convidado na tela Equipe e o vinculo ativa ao entrar.
 */
export default async function ManagerLoginPage({
  searchParams,
}: {
  searchParams: { error?: string; message?: string; email?: string };
}) {
  const manager = await getCurrentManager();
  if (manager && isTenantBlocked(manager.tenant.status)) {
    // Sessao valida, mas o restaurante esta suspenso/cancelado:
    // pagina propria explica o bloqueio (fora do grupo com layout,
    // para nao entrar em loop com o portao do Manager).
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
    <main className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
      <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-brand-600">KataGrowth</p>
      <h1 className="kg-title">FOOD MANAGER</h1>
      <p className="mt-2 text-sm text-ink-600">Login do restaurante.</p>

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
        <GoogleButton next="/manager" />
        <p className="my-4 text-center text-xs text-ink-500">ou entre com e-mail e senha</p>
        <form action={signInManager} className="flex flex-col gap-4">
          <label className="kg-label">
            E-mail
            <Input name="email" type="email" required autoComplete="email" placeholder="voce@restaurante.com.br" defaultValue={searchParams.email ?? ""} />
          </label>
          <label className="kg-label">
            Senha
            <Input name="password" type="password" required autoComplete="current-password" placeholder="Sua senha" />
          </label>
          <Button type="submit" disabled={!configured}>
            Entrar
          </Button>
          <p className="text-sm">
            <Link href="/auth/forgot-password?next=/manager/login" className="text-ink-700 underline underline-offset-4">
              Esqueci minha senha
            </Link>
          </p>
          <p className="text-sm">
            Funcionario novo?{" "}
            <Link href="/manager/signup" className="font-semibold text-ink-950 underline underline-offset-4">
              Criar minha conta
            </Link>
          </p>
        </form>
      </Card>

      {(searchParams.message === "confirm-email" || searchParams.message === "confirmation-resent") && (
        <Card className="mt-4 border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">
            {searchParams.message === "confirmation-resent"
              ? "Novo e-mail de confirmacao enviado. Abra o link dele e depois entre aqui."
              : "Conta criada, mas falta confirmar o e-mail: abra o link que chegou na sua caixa de entrada (confira spam) e depois entre aqui com a sua senha."}
          </p>
          <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="back" value="/manager/login" />
            <label className="kg-label">
              Nao chegou? Reenviar para
              <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" />
            </label>
            <Button type="submit" variant="secondary">Reenviar e-mail de confirmacao</Button>
            <p className="text-xs text-ink-500">
              O envio gratuito tem limite por hora: se aparecer aviso de limite, aguarde alguns minutos
              em vez de tentar varias vezes seguidas.
            </p>
          </form>
        </Card>
      )}
      {searchParams.message === "password-updated" && (
        <Card className="mt-4 border-brand-200 bg-brand-50">
          <p className="text-sm text-brand-900">Senha atualizada. Entra com a senha nova.</p>
        </Card>
      )}

      <p className="mt-6 text-xs leading-relaxed text-ink-500">
        Primeiro acesso de funcionario: o dono cadastra seu nome, e-mail e funcao em Equipe e te
        manda o link do convite; voce confirma seus dados, cria sua senha (ou entra com Google) e a
        tela da sua funcao abre sozinha.
      </p>
    </main>
  );
}
