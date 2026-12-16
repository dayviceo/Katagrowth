// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";
export const dynamic = "force-dynamic";

import Link from "next/link";
import { signUpCustomer } from "@/app/cliente/actions";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Cadastro opcional do cliente (convidado continua pedindo igual). */
export default function CustomerSignupPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string; email?: string };
}) {
  const next =
    searchParams.next?.startsWith("/") && !searchParams.next.startsWith("//")
      ? searchParams.next
      : "/";
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-bold">Criar conta</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Opcional: a conta pre-preenche o checkout nos proximos pedidos. Como convidado, voce pede
        do mesmo jeito, sem conta.
      </p>
      {searchParams.error && (
        <Card className="mt-6 border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{decodeURIComponent(searchParams.error)}</p>
        </Card>
      )}
      <Card className="mt-6">
        <GoogleButton next={next} label="Criar conta com Google" />
        <p className="my-4 text-center text-xs text-neutral-500">ou crie com e-mail e senha</p>
        <form action={signUpCustomer} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Seu nome
            <Input name="name" required autoComplete="name" placeholder="Ex.: Maria" maxLength={80} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            E-mail
            <Input name="email" type="email" required autoComplete="email" defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Crie sua senha (minimo 8 caracteres)
            <Input name="password" type="password" required autoComplete="new-password" placeholder="Sua senha" />
          </label>
          <Button type="submit">Criar conta</Button>
          <p className="text-sm">
            Ja tem conta?{" "}
            <Link href={`/cliente/login?next=${encodeURIComponent(next)}`} className="font-semibold underline underline-offset-4">
              Entrar
            </Link>
          </p>
          <p className="text-sm">
            <Link href={next} className="text-neutral-700 underline underline-offset-4">
              Continuar como convidado
            </Link>
          </p>
        </form>
      </Card>
    </main>
  );
}
