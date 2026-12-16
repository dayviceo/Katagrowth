// Edge Runtime (Cloudflare Pages / next-on-pages).
export const runtime = "edge";
export const dynamic = "force-dynamic";

import Link from "next/link";
import { MEMBER_ROLE_LABELS } from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/env";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { getInviteByToken } from "@/modules/team/service";
import { INVITE_STATE_MESSAGES } from "@/modules/team/invite";
import { acceptInviteLoggedIn, acceptInviteWithPassword } from "@/app/convite/[token]/actions";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Convite com link: mostra restaurante/função, dados pré-preenchidos,
 * funcionário confirma e cria a senha ou entra com Google. Token
 * expirado/usado/inválido: tela honesta pedindo novo link ao dono.
 * Visual: cartão simples e legível — a pessoa vê de cara onde
 * vai trabalhar e em qual função.
 */
export default async function InvitePage({
  params,
  searchParams,
}: {
  params: { token: string };
  searchParams: { error?: string };
}) {
  const configured = isSupabaseConfigured();
  let lookup: Awaited<ReturnType<typeof getInviteByToken>> | null = null;
  let currentEmail: string | null = null;
  if (configured) {
    try {
      lookup = await getInviteByToken(createServiceRoleClient(), params.token);
      const {
        data: { user },
      } = await createSessionClient().auth.getUser();
      currentEmail = user?.email?.toLowerCase() ?? null;
    } catch {
      lookup = null;
    }
  }
  const member = lookup?.member ?? null;
  const valid = lookup?.state === "valid" && member !== null;
  const loggedInAsInvited =
    valid && currentEmail !== null && member!.invited_email?.toLowerCase() === currentEmail;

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
          <span className="ml-auto inline-flex rounded-full border border-brand-300 bg-brand-50 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-brand-900">
            Convite de trabalho
          </span>
        </p>

        <h1 className="kg-title mt-8">Você foi convidado(a) para a equipe</h1>

        {!configured && (
          <Card className="mt-6 border-amber-300 bg-amber-50">
            <p className="text-base text-amber-900">Supabase não configurado neste ambiente.</p>
          </Card>
        )}
        {searchParams.error && (
          <div className="kg-alert-error mt-6" role="alert">{decodeURIComponent(searchParams.error)}</div>
        )}

        {configured && !valid && (
          <Card className="mt-6 border-amber-300 bg-amber-50">
            <p className="flex items-start gap-3 text-base leading-relaxed text-amber-900">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-300 bg-amber-100 font-extrabold text-amber-900" aria-hidden="true">
                !
              </span>
              {lookup ? INVITE_STATE_MESSAGES[lookup.state as Exclude<typeof lookup.state, "valid">] : INVITE_STATE_MESSAGES.invalid}
            </p>
            <p className="mt-4">
              <Link
                href="/manager/login"
                className="inline-flex min-h-11 items-center rounded-full border border-amber-300 bg-white px-5 text-base font-bold text-amber-900 transition-transform active:scale-[0.98]"
              >
                Ir para o login
              </Link>
            </p>
          </Card>
        )}

        {valid && member && (
          <>
            {/* Crachá: onde e em qual função */}
            <section
              className="mt-6 rounded-2xl bg-ink-950 p-6 text-white shadow-soft"
              aria-label="Detalhes do convite"
            >
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-brand-300">
                  Sua tela de trabalho
                </p>
                <p className="mt-2 break-words text-2xl font-extrabold leading-tight tracking-tight">
                  {MEMBER_ROLE_LABELS[member.role]}
                  {lookup?.tenantName ? (
                    <span className="text-ink-100"> · {lookup.tenantName}</span>
                  ) : null}
                </p>
                <p className="mt-2 text-base leading-relaxed text-ink-100">
                  Você foi cadastrado(a) como{" "}
                  <strong className="text-white">{MEMBER_ROLE_LABELS[member.role]}</strong>
                  {lookup?.tenantName ? (
                    <>
                      {" "}no <strong className="text-white">{lookup.tenantName}</strong>
                    </>
                  ) : null}
                  . Confirme seus dados para liberar sua tela de trabalho.
                </p>
                <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-ink-600 bg-ink-900 px-3.5 py-1.5 text-sm font-bold text-white">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-brand-300" aria-hidden="true" />
                  Link válido por 7 dias · só com o e-mail convidado
                </p>
              </div>
            </section>

            <Card className="mt-4">
              {loggedInAsInvited ? (
                <form action={acceptInviteLoggedIn.bind(null, params.token)} className="flex flex-col gap-4">
                  <p className="break-words text-base leading-relaxed text-ink-900">
                    Você já entrou como <strong>{currentEmail}</strong>. É só confirmar para ativar o
                    acesso de {MEMBER_ROLE_LABELS[member.role]}.
                  </p>
                  <Button type="submit" className="min-h-12 w-full bg-brand-600 text-base hover:bg-brand-700">
                    Confirmar e liberar meu acesso
                  </Button>
                </form>
              ) : (
                <>
                  <GoogleButton next={`/convite/${params.token}`} label="Confirmar com Google" />
                  <p className="my-4 flex items-center gap-3 text-center text-sm text-ink-700" aria-hidden="true">
                    <span className="h-px flex-1 bg-ink-100" />
                    use a conta Google do e-mail convidado, ou crie uma senha
                    <span className="h-px flex-1 bg-ink-100" />
                  </p>
                  <form
                    action={acceptInviteWithPassword.bind(null, params.token)}
                    className="flex flex-col gap-4"
                  >
                    <label className="kg-label">
                      Seu nome
                      <Input name="name" required defaultValue={member.display_name ?? ""} maxLength={80} autoComplete="name" />
                    </label>
                    <label className="kg-label">
                      E-mail convidado
                      <Input value={member.invited_email ?? ""} readOnly aria-readonly="true" className="bg-cream-100 text-ink-900" />
                    </label>
                    {member.phone && (
                      <label className="kg-label">
                        Telefone/WhatsApp
                        <Input value={member.phone} readOnly aria-readonly="true" className="bg-cream-100 text-ink-900" />
                      </label>
                    )}
                    <label className="kg-label">
                      Crie sua senha (mínimo 8 caracteres)
                      <Input name="password" type="password" required autoComplete="new-password" placeholder="Sua senha" />
                      <span className="kg-help">Sua senha é sua: o dono não vê nem define.</span>
                    </label>
                    <Button type="submit" className="min-h-12 w-full bg-brand-600 text-base hover:bg-brand-700">
                      Confirmar dados e criar minha conta
                    </Button>
                    <p className="text-base text-ink-700">
                      Já tem conta?{" "}
                      <Link href="/manager/login" className="inline-flex min-h-11 items-center font-bold text-brand-800 underline underline-offset-4">
                        Entrar
                      </Link>{" "}
                      e abrir este link de novo.
                    </p>
                  </form>
                </>
              )}
            </Card>
            <p className="mt-5 text-center text-sm leading-relaxed text-ink-700">
              O link vale por 7 dias e só funciona com o e-mail convidado.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
