"use server";

/**
 * EQUIPE E OPERACAO - primeiro acesso do funcionário.
 * Ele cria a PROPRIA conta (nome, e-mail, senha dele) ou entra com
 * Google. Se o dono já cadastrou esse e-mail na Equipe, o convite
 * ativa ao entrar e ele cai direto na tela da função dele.
 *
 * Diagnostico 2026-12-16: a conta FOI criada, mas "Confirm email"
 * estava ligado e a confirmação não foi feita; nas retentativas o
 * limite gratuito de e-mails do Supabase estourou (429). Por isso:
 * erro sempre especifico (mapAuthError), fluxo guiado de confirmação
 * e reenvio - nunca só "não foi possível criar a conta".
 */
import { redirect } from "next/navigation";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { mapAuthError } from "@/lib/auth/auth-errors";
import { signupSchema } from "@/modules/team/schemas";
import { activatePendingInvites } from "@/modules/team/service";
import { getCurrentManager } from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";
import { guardFormRequest } from "@/lib/security/request-guard";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

function backWithError(message: string, email?: string): never {
  const params = new URLSearchParams({ error: message });
  if (email) params.set("email", email);
  redirect(`/manager/signup?${params.toString()}`);
}

export async function signUpManager(formData: FormData): Promise<void> {
  const guard = await guardFormRequest(formData, "signup-manager", RATE_LIMITS.signup);
  if (!guard.ok) backWithError(guard.message);
  if (!isSupabaseConfigured()) redirect("/manager/signup?error=config");
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    backWithError(parsed.error.issues[0]?.message ?? "Confira os campos.");
  }
  const supabase = createSessionClient();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { name: parsed.data.name },
      emailRedirectTo: siteUrl ? `${siteUrl}/auth/callback?next=/manager` : undefined,
    },
  });
  if (error) {
    backWithError(mapAuthError(error).message, parsed.data.email);
  }
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    backWithError(
      "Já existe uma conta com esse e-mail. Entre pelo login com a sua senha - ou use Esqueci minha senha. Se ainda não confirmou o e-mail, peça um novo envio abaixo.",
      parsed.data.email,
    );
  }
  if (!data.session || !data.user) {
    redirect(`/manager/login?message=confirm-email&email=${encodeURIComponent(parsed.data.email)}`);
  }
  try {
    await activatePendingInvites(createServiceRoleClient(), data.user);
  } catch {
    /* portão do Manager tenta de novo ao abrir */
  }
  const manager = await getCurrentManager();
  if (!manager) redirect("/manager/login?error=notenant");
  redirect(roleHomePath(manager.role));
}

/** Reenvia o e-mail de confirmação (respeita o limite do provedor). */
export async function resendConfirmation(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const back = String(formData.get("back") ?? "/manager/login");
  const safeBack = back.startsWith("/") && !back.startsWith("//") ? back : "/manager/login";
  if (!email) {
    redirect(`${safeBack}?error=${encodeURIComponent("Informe o e-mail para reenviar a confirmação.")}`);
  }
  const supabase = createSessionClient();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: siteUrl ? `${siteUrl}/auth/callback?next=/manager` : undefined,
    },
  });
  if (error) {
    redirect(`${safeBack}?error=${encodeURIComponent(mapAuthError(error).message)}&email=${encodeURIComponent(email)}`);
  }
  redirect(`${safeBack}?message=confirmation-resent&email=${encodeURIComponent(email)}`);
}
