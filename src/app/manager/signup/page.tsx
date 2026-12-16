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

/**
 * EQUIPE E OPERACAO - criar conta do funcionario.
 * Use o MESMO e-mail que o dono cadastrou na tela Equipe: ao entrar,
 * o acesso a tela da sua funcao (garcom, cozinha, entregador) ativa
 * sozinho. A senha e sua; o dono nao ve nem define.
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
    <main className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
      <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-brand-600">KataGrowth</p>
      <h1 className="kg-title">Criar minha conta</h1>
      <p className="mt-2 text-sm text-ink-600">
        Para funcionarios do restaurante. Use o mesmo e-mail que o dono cadastrou na Equipe — ao
        entrar, sua tela de trabalho (garcom, cozinha ou entregas) abre sozinha.
      </p>

      {!configured && (
        <Card className="mt-6 border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">Supabase nao configurado neste ambiente.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="mt-6 border-red-200 bg-red-50">
          <p className="text-sm text-red-900">{decodeURIComponent(searchParams.error)}</p>
        </Card>
      )}

      <Card className="mt-6">
        <GoogleButton next="/manager" label="Criar conta com Google" />
        <p className="my-4 text-center text-xs text-ink-500">ou crie com e-mail e senha</p>
        <form action={signUpManager} className="flex flex-col gap-4">
          <label className="kg-label">
            Seu nome
            <Input name="name" required autoComplete="name" placeholder="Ex.: Maria" maxLength={80} />
          </label>
          <label className="kg-label">
            E-mail (o mesmo do cadastro na Equipe)
            <Input name="email" type="email" required autoComplete="email" placeholder="voce@email.com" defaultValue={searchParams.email ?? ""} />
          </label>
          <label className="kg-label">
            Crie sua senha (minimo 8 caracteres)
            <Input name="password" type="password" required autoComplete="new-password" placeholder="Sua senha" />
          </label>
          <Button type="submit" disabled={!configured}>
            Criar conta e entrar
          </Button>
          <p className="text-sm">
            Ja tem conta?{" "}
            <Link href="/manager/login" className="text-ink-700 underline underline-offset-4">
              Entrar
            </Link>
          </p>
        </form>
      </Card>

      <Card className="mt-4">
        <p className="text-sm font-semibold">Ja criou a conta e falta confirmar o e-mail?</p>
        <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
          <input type="hidden" name="back" value="/manager/signup" />
          <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" />
          <Button type="submit" variant="secondary">Reenviar e-mail de confirmacao</Button>
        </form>
        {searchParams.message === "confirmation-resent" && (
          <p className="mt-2 text-sm text-green-800">Novo e-mail de confirmacao enviado.</p>
        )}
      </Card>

      <p className="mt-6 text-xs leading-relaxed text-ink-500">
        Se o dono ainda nao cadastrou seu e-mail, a conta e criada mas o painel nao abre ate ele
        cadastrar voce em Equipe com este mesmo e-mail. Depois e so entrar de novo.
      </p>
    </main>
  );
}
