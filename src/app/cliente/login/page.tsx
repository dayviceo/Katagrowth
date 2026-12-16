// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";
export const dynamic = "force-dynamic";

import Link from "next/link";
import { signInCustomer } from "@/app/cliente/actions";
import { resendConfirmation } from "@/app/manager/signup/actions";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Login opcional do cliente. Convidado pede sem conta, igual. */
export default function CustomerLoginPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string; message?: string; email?: string };
}) {
  const next =
    searchParams.next?.startsWith("/") && !searchParams.next.startsWith("//")
      ? searchParams.next
      : "/";
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
      <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-brand-600">KataGrowth</p>
      <h1 className="kg-title">Entrar</h1>
      <p className="mt-2 text-sm text-ink-600">
        Conta e opcional: ela so pre-preenche seu nome, telefone e endereco no proximo pedido.
        Como convidado, voce pede do mesmo jeito.
      </p>
      {searchParams.error && (
        <Card className="mt-6 border-red-200 bg-red-50">
          <p className="text-sm text-red-900">{decodeURIComponent(searchParams.error)}</p>
        </Card>
      )}
      {(searchParams.message === "confirm-email" || searchParams.message === "confirmation-resent") && (
        <Card className="mt-6 border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">
            {searchParams.message === "confirmation-resent"
              ? "Novo e-mail de confirmacao enviado. Abra o link dele e depois entre aqui."
              : "Conta criada, mas falta confirmar o e-mail: abra o link da sua caixa de entrada (confira spam) e depois entre aqui."}
          </p>
          <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="back" value="/cliente/login" />
            <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" />
            <Button type="submit" variant="secondary">Reenviar e-mail de confirmacao</Button>
          </form>
        </Card>
      )}
      <Card className="mt-6">
        <GoogleButton next={next} />
        <p className="my-4 text-center text-xs text-ink-500">ou entre com e-mail e senha</p>
        <form action={signInCustomer} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <label className="kg-label">
            E-mail
            <Input name="email" type="email" required autoComplete="email" defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" />
          </label>
          <label className="kg-label">
            Senha
            <Input name="password" type="password" required autoComplete="current-password" placeholder="Sua senha" />
          </label>
          <Button type="submit">Entrar</Button>
          <p className="text-sm">
            Ainda nao tem conta?{" "}
            <Link href={`/cliente/cadastro?next=${encodeURIComponent(next)}`} className="font-semibold underline underline-offset-4">
              Criar conta
            </Link>
          </p>
          <p className="text-sm">
            <Link href={next} className="text-ink-700 underline underline-offset-4">
              Continuar como convidado
            </Link>
          </p>
        </form>
      </Card>
    </main>
  );
}
