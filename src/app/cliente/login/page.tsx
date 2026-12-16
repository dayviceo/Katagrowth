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

/**
 * Login opcional do cliente. Convidado pede sem conta, igual.
 * Porta do cliente: quente e acolhedora (acento laranja), com o
 * caminho de convidado sempre visível — nunca um beco sem saída.
 */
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
    <main className="relative min-h-screen overflow-hidden bg-[#fff8f1]">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(540px 300px at 100% -10%, rgb(234 88 12 / .16), transparent 65%), radial-gradient(440px 250px at -10% 105%, rgb(245 158 11 / .16), transparent 60%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-ink-950">
            Kata<span className="text-brand-600">Growth</span>
          </span>
          <span className="ml-auto inline-flex rounded-full bg-orange-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-orange-800">
            Cliente
          </span>
        </p>

        <span className="mt-9 flex h-14 w-14 items-center justify-center rounded-[20px] bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-soft" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current">
            <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4 0-7.5 2-8.5 5.5a1 1 0 0 0 1 1.5h15a1 1 0 0 0 1-1.5C19.5 16 16 14 12 14Z" />
          </svg>
        </span>
        <h1 className="kg-title mt-4">Que bom te ver de novo</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          A conta é opcional: ela só pré-preenche seu nome, telefone e endereço no próximo pedido.
          Como convidado, você pede do mesmo jeito.
        </p>

        {searchParams.error && (
          <div className="kg-alert-error mt-6" role="alert">{decodeURIComponent(searchParams.error)}</div>
        )}
        {(searchParams.message === "confirm-email" || searchParams.message === "confirmation-resent") && (
          <Card className="mt-6 border-amber-200 bg-amber-50">
            <p className="text-sm leading-relaxed text-amber-900">
              {searchParams.message === "confirmation-resent"
                ? "Novo e-mail de confirmação enviado. Abra o link dele e depois entre aqui."
                : "Conta criada, mas falta confirmar o e-mail: abra o link da sua caixa de entrada (confira spam) e depois entre aqui."}
            </p>
            <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
              <input type="hidden" name="back" value="/cliente/login" />
              <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" aria-label="E-mail para reenviar a confirmação" />
              <Button type="submit" variant="secondary">Reenviar e-mail de confirmação</Button>
            </form>
          </Card>
        )}

        <Card className="mt-6 border-orange-100">
          <GoogleButton next={next} />
          <p className="my-4 flex items-center gap-3 text-center text-xs text-ink-500" aria-hidden="true">
            <span className="h-px flex-1 bg-ink-100" />
            ou entre com e-mail e senha
            <span className="h-px flex-1 bg-ink-100" />
          </p>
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
            <Button
              type="submit"
              className="min-h-12 w-full bg-gradient-to-b from-orange-500 to-orange-600 text-base shadow-soft hover:from-orange-400 hover:to-orange-600"
            >
              Entrar
            </Button>
            <p className="text-center text-sm text-ink-600">
              Ainda não tem conta?{" "}
              <Link href={`/cliente/cadastro?next=${encodeURIComponent(next)}`} className="font-bold text-orange-700 underline-offset-4 hover:underline">
                Criar conta
              </Link>
            </p>
          </form>
        </Card>

        <Link
          href={next}
          className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-dashed border-orange-200 bg-white/70 px-5 text-sm font-bold text-ink-800 transition-colors hover:border-orange-300 hover:bg-white"
        >
          Continuar como convidado — pedir sem conta
          <span aria-hidden="true">→</span>
        </Link>
        <p className="mt-3 text-center text-xs text-ink-500">
          Sem conta, o pedido funciona igual: só pedimos seus dados na hora de enviar.
        </p>
      </div>
    </main>
  );
}
