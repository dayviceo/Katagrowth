// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";
export const dynamic = "force-dynamic";

import Link from "next/link";
import { signUpCustomer } from "@/app/cliente/actions";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PERKS = [
  "Nome, telefone e endereço já preenchidos no próximo pedido",
  "Checkout mais rápido, sem digitar tudo de novo",
];

/**
 * Cadastro opcional do cliente (convidado continua pedindo igual).
 * Mesmo visual neutro do login do cliente, com os benefícios
 * reais da conta e o caminho de convidado sempre visível.
 */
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
    <main className="min-h-screen bg-cream-50">
      <div className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-ink-950">
            Kata<span className="text-brand-600">Growth</span>
          </span>
          <span className="ml-auto inline-flex rounded-full border border-ink-300 bg-white px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-ink-800">
            Cliente
          </span>
        </p>

        <span className="mt-9 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink-900 text-white" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current">
            <path d="M12 21s-7.5-4.6-9.7-9A5.4 5.4 0 0 1 12 6.2 5.4 5.4 0 0 1 21.7 12C19.5 16.4 12 21 12 21Z" />
          </svg>
        </span>
        <h1 className="kg-title mt-4">Criar sua conta</h1>
        <p className="mt-2 text-base leading-relaxed text-ink-700">
          Opcional: a conta pré-preenche o checkout nos próximos pedidos. Como convidado, você pede
          do mesmo jeito, sem conta.
        </p>

        <ul className="mt-4 flex flex-col gap-2" aria-label="Benefícios da conta">
          {PERKS.map((perk) => (
            <li key={perk} className="flex items-start gap-2.5 text-base font-medium text-ink-900">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-800" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                  <path d="m5 13 4 4L19 7" />
                </svg>
              </span>
              {perk}
            </li>
          ))}
        </ul>

        {searchParams.error && (
          <div className="kg-alert-error mt-6" role="alert">{decodeURIComponent(searchParams.error)}</div>
        )}

        <Card className="mt-6">
          <GoogleButton next={next} label="Criar conta com Google" />
          <p className="my-4 flex items-center gap-3 text-center text-sm text-ink-700" aria-hidden="true">
            <span className="h-px flex-1 bg-ink-100" />
            ou crie com e-mail e senha
            <span className="h-px flex-1 bg-ink-100" />
          </p>
          <form action={signUpCustomer} className="flex flex-col gap-4">
            <input type="hidden" name="next" value={next} />
            <label className="kg-label">
              Seu nome
              <Input name="name" required autoComplete="name" placeholder="Ex.: Maria" maxLength={80} />
            </label>
            <label className="kg-label">
              E-mail
              <Input name="email" type="email" required autoComplete="email" defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" />
            </label>
            <label className="kg-label">
              Crie sua senha (mínimo 8 caracteres)
              <Input name="password" type="password" required autoComplete="new-password" placeholder="Sua senha" />
            </label>
            <Button
              type="submit"
              className="min-h-12 w-full bg-brand-600 text-base hover:bg-brand-700"
            >
              Criar conta
            </Button>
            <p className="text-center text-base text-ink-700">
              Já tem conta?{" "}
              <Link href={`/cliente/login?next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center font-bold text-brand-800 underline underline-offset-4">
                Entrar
              </Link>
            </p>
          </form>
        </Card>

        <Link
          href={next}
          className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-dashed border-ink-300 bg-white px-5 text-center text-base font-bold text-ink-950 transition-colors hover:border-ink-600"
        >
          Continuar como convidado — pedir sem conta
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </main>
  );
}
