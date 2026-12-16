"use server";

/**
 * EQUIPE E OPERACAO - primeiro acesso do funcionario.
 * Ele cria a PROPRIA conta (nome, e-mail, senha dele). Se o dono ja
 * cadastrou esse e-mail na Equipe, o convite ativa ao entrar e ele cai
 * direto na tela da funcao dele. Sem convite, a conta existe mas o
 * Manager nao abre (erro=notenant) ate o dono cadastrar o e-mail.
 */
import { redirect } from "next/navigation";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { signupSchema } from "@/modules/team/schemas";
import { activatePendingInvites } from "@/modules/team/service";
import { getCurrentManager } from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";

export async function signUpManager(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/manager/signup?error=config");
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    redirect(
      `/manager/signup?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Confira os campos.")}`,
    );
  }
  const supabase = createSessionClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { name: parsed.data.name } },
  });
  if (error) {
    redirect(
      `/manager/signup?error=${encodeURIComponent(
        /already|registered|exists/i.test(error.message)
          ? "Ja existe conta com esse e-mail. Entre pelo login com a sua senha."
          : "Nao foi possivel criar a conta. Confira os dados e tente de novo.",
      )}`,
    );
  }
  if (!data.session || !data.user) {
    // Confirmacao de e-mail ligada no Supabase: confirmar e depois entrar.
    redirect("/manager/login?message=confirm-email");
  }
  try {
    await activatePendingInvites(createServiceRoleClient(), data.user);
  } catch {
    /* portao do Manager tenta de novo ao abrir */
  }
  const manager = await getCurrentManager();
  if (!manager) redirect("/manager/login?error=notenant");
  redirect(roleHomePath(manager.role));
}
