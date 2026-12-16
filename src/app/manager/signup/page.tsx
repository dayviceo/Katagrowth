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

const STEPS = [
  "O dono cadastra você em Equipe com este e-mail",
  "Você cria sua conta aqui (a senha é só sua)",
  "Ao entrar, sua tela de trabalho abre sozinha",
];

/**
 * EQUIPE E OPERAÇÃO — criar conta do funcionário.
 * Porta da equipe: acento violeta (pessoas/funções) e os 3 passos do
 * primeiro acesso, para não confundir com o login do dono nem com a
 * conta do cliente. Use o MESMO e-mail que o dono cadastrou na tela
 * Equipe: ao entrar, o acesso à tela da sua função (garçom, cozinha,
 * entregador) ativa sozinho. A senha é sua; o dono não vê nem define.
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
    <main className="relative min-h-screen overflow-hidden bg-[#f7f4fc]">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(520px 280px at 100% -10%, rgb(124 58 237 / .16), transparent 65%), radial-gradient(420px 240px at -10% 105%, rgb(34 163 95 / .12), transparent 60%)",
        }}
      />
      <div className="relative mx-auto flex w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-ink-950">
            Kata<span className="text-brand-600">Growth</span>
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-violet-800">
            Equipe
          </span>
        </p>

        <h1 className="kg-title mt-8">Criar minha conta</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          Para funcionários do restaurante. Use o mesmo e-mail que o dono cadastrou na Equipe — ao
          entrar, sua tela de trabalho (garçom, cozinha ou entregas) abre sozinha.
        </p>

        <ol className="mt-5 flex flex-col gap-2" aria-label="Como funciona o primeiro acesso">
          {STEPS.map((step, i) => (
            <li key={step} className="flex items-center gap-3 rounded-2xl border border-violet-100 bg-white/80 px-3.5 py-2.5 text-sm font-medium text-ink-800">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-extrabold text-white" aria-hidden="true">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        {!configured && (
          <Card className="mt-6 border-amber-200 bg-amber-50">
            <p className="text-sm text-amber-900">Supabase não configurado neste ambiente.</p>
          </Card>
        )}
        {searchParams.error && (
          <div className="kg-alert-error mt-6" role="alert">{decodeURIComponent(searchParams.error)}</div>
        )}

        <Card className="mt-6 border-violet-100">
          <GoogleButton next="/manager" label="Criar conta com Google" />
          <p className="my-4 flex items-center gap-3 text-center text-xs text-ink-500" aria-hidden="true">
            <span className="h-px flex-1 bg-ink-100" />
            ou crie com e-mail e senha
            <span className="h-px flex-1 bg-ink-100" />
          </p>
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
              Crie sua senha (mínimo 8 caracteres)
              <Input name="password" type="password" required autoComplete="new-password" placeholder="Sua senha" />
              <span className="kg-help">Sua senha é só sua: o dono não vê nem define.</span>
            </label>
            <Button type="submit" disabled={!configured} className="min-h-12 w-full text-base">
              Criar conta e entrar
            </Button>
            <p className="text-sm text-ink-600">
              Já tem conta?{" "}
              <Link href="/manager/login" className="font-bold text-brand-700 underline-offset-4 hover:underline">
                Entrar
              </Link>
            </p>
          </form>
        </Card>

        <Card className="mt-4">
          <p className="text-sm font-semibold text-ink-900">Já criou a conta e falta confirmar o e-mail?</p>
          <form action={resendConfirmation} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="back" value="/manager/signup" />
            <Input name="email" type="email" required defaultValue={searchParams.email ?? ""} placeholder="voce@email.com" aria-label="E-mail para reenviar a confirmação" />
            <Button type="submit" variant="secondary">Reenviar e-mail de confirmação</Button>
          </form>
          {searchParams.message === "confirmation-resent" && (
            <p className="mt-2 text-sm font-medium text-brand-800">Novo e-mail de confirmação enviado.</p>
          )}
        </Card>

        <p className="mt-6 text-xs leading-relaxed text-ink-500">
          Se o dono ainda não cadastrou seu e-mail, a conta é criada mas o painel não abre até ele
          cadastrar você em Equipe com este mesmo e-mail. Depois é só entrar de novo.
        </p>
      </div>
    </main>
  );
}
