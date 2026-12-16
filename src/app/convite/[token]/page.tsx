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
 * Convite com link: mostra restaurante/funcao, dados pre-preenchidos,
 * funcionario confirma e cria a senha ou entra com Google. Token
 * expirado/usado/invalido: tela honesta pedindo novo link ao dono.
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
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-wide text-neutral-500">KataGrowth</p>
      <h1 className="mt-1 text-2xl font-bold">Convite de trabalho</h1>

      {!configured && (
        <Card className="mt-6 border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">Supabase nao configurado neste ambiente.</p>
        </Card>
      )}
      {searchParams.error && (
        <Card className="mt-6 border-red-300 bg-red-50">
          <p className="text-sm text-red-900">{decodeURIComponent(searchParams.error)}</p>
        </Card>
      )}

      {configured && !valid && (
        <Card className="mt-6 border-amber-300 bg-amber-50">
          <p className="text-sm text-amber-900">
            {lookup ? INVITE_STATE_MESSAGES[lookup.state as Exclude<typeof lookup.state, "valid">] : INVITE_STATE_MESSAGES.invalid}
          </p>
          <p className="mt-3 text-sm">
            <Link href="/manager/login" className="font-semibold underline underline-offset-4">
              Ir para o login
            </Link>
          </p>
        </Card>
      )}

      {valid && member && (
        <>
          <p className="mt-2 text-sm text-neutral-600">
            Voce foi cadastrado(a) como{" "}
            <strong>{MEMBER_ROLE_LABELS[member.role]}</strong>
            {lookup?.tenantName ? (
              <>
                {" "}no <strong>{lookup.tenantName}</strong>
              </>
            ) : null}
            . Confirme seus dados para liberar sua tela de trabalho.
          </p>
          <Card className="mt-6">
            {loggedInAsInvited ? (
              <form action={acceptInviteLoggedIn.bind(null, params.token)} className="flex flex-col gap-4">
                <p className="text-sm">
                  Voce ja entrou como <strong>{currentEmail}</strong>. E so confirmar para ativar o
                  acesso de {MEMBER_ROLE_LABELS[member.role]}.
                </p>
                <Button type="submit">Confirmar e liberar meu acesso</Button>
              </form>
            ) : (
              <>
                <GoogleButton next={`/convite/${params.token}`} label="Confirmar com Google" />
                <p className="my-4 text-center text-xs text-neutral-500">
                  use a conta Google do e-mail convidado, ou crie uma senha
                </p>
                <form
                  action={acceptInviteWithPassword.bind(null, params.token)}
                  className="flex flex-col gap-4"
                >
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Seu nome
                    <Input name="name" required defaultValue={member.display_name ?? ""} maxLength={80} />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    E-mail convidado
                    <Input value={member.invited_email ?? ""} readOnly aria-readonly="true" />
                  </label>
                  {member.phone && (
                    <label className="flex flex-col gap-1 text-sm font-medium">
                      Telefone/WhatsApp
                      <Input value={member.phone} readOnly aria-readonly="true" />
                    </label>
                  )}
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Crie sua senha (minimo 8 caracteres)
                    <Input name="password" type="password" required autoComplete="new-password" placeholder="Sua senha" />
                  </label>
                  <Button type="submit">Confirmar dados e criar minha conta</Button>
                  <p className="text-sm">
                    Ja tem conta?{" "}
                    <Link href="/manager/login" className="underline underline-offset-4">
                      Entrar
                    </Link>{" "}
                    e abrir este link de novo.
                  </p>
                </form>
              </>
            )}
          </Card>
          <p className="mt-6 text-xs leading-relaxed text-neutral-500">
            O link vale por 7 dias e so funciona com o e-mail convidado. Sua senha e sua: o dono nao
            ve nem define.
          </p>
        </>
      )}
    </main>
  );
}
