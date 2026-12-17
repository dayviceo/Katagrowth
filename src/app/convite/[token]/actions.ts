"use server";

/**
 * Convite com link: a pessoa confirma os dados e cria a própria senha
 * (ou entra com Google na página). A ativacao exige sessão com o MESMO
 * e-mail convidado — o link sozinho não cria acesso sem provar a conta.
 */
import { redirect } from "next/navigation";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { mapAuthError } from "@/lib/auth/auth-errors";
import { signupSchema } from "@/modules/team/schemas";
import { activateInviteByToken, getInviteByToken } from "@/modules/team/service";
import { roleHomePath } from "@/lib/auth/roles";
import { OrderValidationError } from "@/modules/orders/pricing";
import { guardFormRequest } from "@/lib/security/request-guard";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

function back(token: string, message: string): never {
  redirect(`/convite/${token}?error=${encodeURIComponent(message)}`);
}

export async function acceptInviteWithPassword(
  token: string,
  formData: FormData,
): Promise<void> {
  const guard = await guardFormRequest(formData, "signup-convite", RATE_LIMITS.signup);
  if (!guard.ok) back(token, guard.message);
  if (!isSupabaseConfigured()) back(token, "O convite ainda não está liberado neste ambiente. Avise o dono do restaurante.");
  const service = createServiceRoleClient();
  const lookup = await getInviteByToken(service, token);
  if (lookup.state !== "valid" || !lookup.member) {
    back(token, "Este link de convite não está mais válido. Peça um novo ao dono.");
  }
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: lookup.member!.invited_email,
    password: formData.get("password"),
  });
  if (!parsed.success) back(token, parsed.error.issues[0]?.message ?? "Confira os campos.");
  const supabase = createSessionClient();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { name: parsed.data.name },
      emailRedirectTo: siteUrl
        ? `${siteUrl}/auth/callback?next=${encodeURIComponent(`/convite/${token}`)}`
        : undefined,
    },
  });
  if (error) back(token, mapAuthError(error).message);
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    back(
      token,
      "Já existe uma conta com esse e-mail. Entre pelo login (ou Google) e abra este link de novo para ativar.",
    );
  }
  if (!data.session || !data.user) {
    redirect(
      `/manager/login?message=confirm-email&email=${encodeURIComponent(parsed.data.email)}`,
    );
  }
  try {
    const member = await activateInviteByToken(service, token, data.user);
    redirect(roleHomePath(member.role));
  } catch (e) {
    if (e instanceof OrderValidationError) back(token, e.message);
    throw e;
  }
}

/** Já logado com o e-mail convidado: só confirmar e ativar. */
export async function acceptInviteLoggedIn(token: string): Promise<void> {
  const supabase = createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) back(token, "Entre com o e-mail convidado para ativar o acesso.");
  try {
    const member = await activateInviteByToken(createServiceRoleClient(), token, user!);
    redirect(roleHomePath(member.role));
  } catch (e) {
    if (e instanceof OrderValidationError) back(token, e.message);
    throw e;
  }
}
