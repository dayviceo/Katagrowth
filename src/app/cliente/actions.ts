"use server";

/**
 * Conta OPCIONAL do cliente: pre-preenche o checkout (nome, telefone,
 * endereço) e guarda o perfil. Convidado continua pedindo igual —
 * conta nunca bloqueia o pedido. Erros sempre especificos.
 */
import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { mapAuthError } from "@/lib/auth/auth-errors";
import { signupSchema } from "@/modules/team/schemas";
import { guardFormRequest } from "@/lib/security/request-guard";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

function safeNext(raw: FormDataEntryValue | null): string {
  const value = String(raw ?? "");
  return value.startsWith("/") && !value.startsWith("//") ? value.slice(0, 500) : "/";
}

export async function signUpCustomer(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  const guard = await guardFormRequest(formData, "signup-cliente", RATE_LIMITS.signup);
  if (!guard.ok) {
    redirect(`/cliente/cadastro?next=${encodeURIComponent(next)}&error=${encodeURIComponent(guard.message)}`);
  }
  if (!isSupabaseConfigured()) redirect(`/cliente/cadastro?next=${encodeURIComponent(next)}&error=config`);
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    redirect(
      `/cliente/cadastro?next=${encodeURIComponent(next)}&error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Confira os campos.")}`,
    );
  }
  const supabase = createSessionClient();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { name: parsed.data.name },
      emailRedirectTo: siteUrl
        ? `${siteUrl}/auth/callback?next=${encodeURIComponent(next)}`
        : undefined,
    },
  });
  if (error) {
    redirect(
      `/cliente/cadastro?next=${encodeURIComponent(next)}&error=${encodeURIComponent(mapAuthError(error).message)}&email=${encodeURIComponent(parsed.data.email)}`,
    );
  }
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    redirect(
      `/cliente/login?next=${encodeURIComponent(next)}&error=${encodeURIComponent("Já existe uma conta com esse e-mail. Entre com a sua senha.")}&email=${encodeURIComponent(parsed.data.email)}`,
    );
  }
  if (!data.session || !data.user) {
    redirect(
      `/cliente/login?next=${encodeURIComponent(next)}&message=confirm-email&email=${encodeURIComponent(parsed.data.email)}`,
    );
  }
  await supabase
    .from("customer_profiles")
    .upsert(
      { user_id: data.user.id, name: parsed.data.name },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
  redirect(next);
}

export async function signInCustomer(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  const guard = await guardFormRequest(formData, "login-cliente", RATE_LIMITS.login);
  if (!guard.ok) {
    redirect(`/cliente/login?next=${encodeURIComponent(next)}&error=${encodeURIComponent(guard.message)}`);
  }
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!isSupabaseConfigured() || !email || !password) {
    redirect(`/cliente/login?next=${encodeURIComponent(next)}&error=${encodeURIComponent("Preencha e-mail e senha.")}`);
  }
  const supabase = createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect(
      `/cliente/login?next=${encodeURIComponent(next)}&error=${encodeURIComponent(mapAuthError(error).message)}&email=${encodeURIComponent(email)}`,
    );
  }
  redirect(next);
}

export async function signOutCustomer(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  if (isSupabaseConfigured()) {
    await createSessionClient().auth.signOut();
  }
  redirect(next);
}
