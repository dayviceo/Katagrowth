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
import { PasswordInput } from "@/components/ui/password-input";
import { friendlyFormError } from "@/lib/auth/form-error";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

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
    <main className="min-h-dvh bg-[var(--kg-bg)]">
      <div className="mx-auto flex min-h-screen w-full max-w-md kg-rise flex-col justify-center px-5 py-6 sm:py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--kg-primary)] text-[var(--kg-on-primary)]" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-[var(--kg-text)]">
            Kata<span className="text-[var(--kg-on-primary-soft)]">Growth</span>
          </span>
          <span className="ml-auto inline-flex shrink-0 whitespace-nowrap rounded-full border border-[var(--kg-status-ready-dot)] bg-[var(--kg-primary-soft)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--kg-on-primary-soft)]">
            Convite de trabalho
          </span>
        </p>

        <h1 className="kg-title mt-6">Você foi convidado(a) para a equipe</h1>

        {!configured && (
          <Card className="mt-6 border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)]">
            <p className="text-base text-[var(--kg-status-new-fg)]">O convite ainda não está liberado neste ambiente. Avise o dono do restaurante.</p>
          </Card>
        )}
        {friendlyFormError(searchParams.error) && (
          <div id="form-erro" className="kg-alert-error mt-6" role="alert">{friendlyFormError(searchParams.error)}</div>
        )}

        {configured && !valid && (
          <Card className="mt-6 border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)]">
            <p className="flex items-start gap-3 text-base leading-relaxed text-[var(--kg-status-new-fg)]">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--kg-status-new-dot)] bg-[var(--kg-status-new-bg)] font-extrabold text-[var(--kg-status-new-fg)]" aria-hidden="true">
                !
              </span>
              {lookup ? INVITE_STATE_MESSAGES[lookup.state as Exclude<typeof lookup.state, "valid">] : INVITE_STATE_MESSAGES.invalid}
            </p>
            <p className="mt-4">
              <Link
                href="/manager/login"
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--kg-status-new-dot)] bg-[var(--kg-surface)] px-5 text-base font-bold text-[var(--kg-status-new-fg)] transition-transform active:scale-[0.98]"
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
              className="kg-active kg-rise kg-rise-1 mt-5 rounded-[var(--kg-radius-lg)] p-5 shadow-[var(--kg-shadow-lg)] sm:p-6"
              aria-label="Detalhes do convite"
            >
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] opacity-70">
                  Sua tela de trabalho
                </p>
                <p className="mt-2 break-words text-2xl font-extrabold leading-tight tracking-tight">
                  {MEMBER_ROLE_LABELS[member.role]}
                  {lookup?.tenantName ? (
                    <span className="opacity-80"> · {lookup.tenantName}</span>
                  ) : null}
                </p>
                <p className="mt-2 text-base leading-relaxed opacity-80">
                  Confirme seus dados para liberar sua tela de trabalho.
                </p>
                <p className="mt-4 inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-current px-3.5 py-1.5 text-sm font-bold">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--kg-primary)]" aria-hidden="true" />
                  Link válido por 7 dias · só com o e-mail convidado
                </p>
              </div>
            </section>

            <Card className="kg-rise kg-rise-2 mt-4 shadow-[var(--kg-shadow-lg)] sm:p-6">
              {loggedInAsInvited ? (
                <form action={acceptInviteLoggedIn.bind(null, params.token)} className="flex flex-col gap-4">
                  <p className="break-words text-base leading-relaxed text-[var(--kg-text)]">
                    Você já entrou como <strong className="break-all">{currentEmail}</strong>. É só confirmar para ativar o
                    acesso de {MEMBER_ROLE_LABELS[member.role]}.
                  </p>
                  <Button type="submit" className="min-h-12 w-full text-base">
                    Confirmar e liberar meu acesso
                  </Button>
                </form>
              ) : (
                <>
                  <GoogleButton next={`/convite/${params.token}`} label="Confirmar com Google" />
                  <p className="my-4 flex items-center gap-3 text-center text-sm text-[var(--kg-muted)]" aria-hidden="true">
                    <span className="h-px flex-1 bg-[var(--kg-border)]" />
                    use a conta Google do e-mail convidado, ou crie uma senha
                    <span className="h-px flex-1 bg-[var(--kg-border)]" />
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
                      <Input value={member.invited_email ?? ""} readOnly aria-readonly="true" className="bg-[var(--kg-surface-2)] text-[var(--kg-text)]" />
                    </label>
                    {member.phone && (
                      <label className="kg-label">
                        Telefone/WhatsApp
                        <Input value={member.phone} readOnly aria-readonly="true" className="bg-[var(--kg-surface-2)] text-[var(--kg-text)]" />
                      </label>
                    )}
                    <label className="kg-label">
                      Crie sua senha (mínimo 8 caracteres)
                      <PasswordInput name="password"  required autoComplete="new-password" placeholder="Sua senha" />
                      <span className="kg-help">Sua senha é sua: o dono não vê nem define.</span>
                    </label>
                    <TurnstileWidget />
                    <Button type="submit" className="min-h-12 w-full text-base">
                      Confirmar dados e criar minha conta
                    </Button>
                    <p className="text-base text-[var(--kg-muted)]">
                      Já tem conta?{" "}
                      <Link href="/manager/login" className="inline-flex min-h-11 items-center font-bold text-[var(--kg-on-primary-soft)] underline underline-offset-4">
                        Entrar
                      </Link>{" "}
                      e abrir este link de novo.
                    </p>
                  </form>
                </>
              )}
            </Card>
          </>
        )}
      </div>
    </main>
  );
}
