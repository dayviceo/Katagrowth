"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import {
  getManagerSessionState,
  managerLoginRedirectPath,
  validateManagerReturnTo,
} from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";
import { activatePendingInvites } from "@/modules/team/service";
import { mapAuthError } from "@/lib/auth/auth-errors";
import { guardFormRequest } from "@/lib/security/request-guard";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

const loginSchema = z.object({
  email: z.string().email("E-mail inválido"),
  password: z.string().min(1, "Senha obrigatória"),
});

/** Volta ao login preservando o caminho de retorno validado. */
function loginErrorPath(error: string, returnTo: string | null, email?: string): string {
  const params = new URLSearchParams({ error });
  if (email) params.set("email", email);
  if (returnTo) params.set("returnTo", returnTo);
  return `/manager/login?${params.toString()}`;
}

/** Login do restaurante (Supabase Auth, e-mail/senha). O vinculo ao
 * tenant e resolvido em tenant_members pelo portão (ver lib/auth/manager).
 * Com vinculo, volta para a tela de onde a pessoa caiu (returnTo
 * validado) ou para a tela da função; sem vinculo/falha temporaria,
 * volta ao login com o motivo certo (P0-3). */
export async function signInManager(formData: FormData): Promise<void> {
  const returnTo = validateManagerReturnTo(formData.get("returnTo"));
  const guard = await guardFormRequest(formData, "login-manager", RATE_LIMITS.login);
  if (!guard.ok) redirect(loginErrorPath(guard.message, returnTo));
  if (!isSupabaseConfigured()) {
    redirect(loginErrorPath("config", returnTo));
  }
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    redirect(loginErrorPath("invalid", returnTo));
  }
  const supabase = createSessionClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    const mapped = mapAuthError(error);
    redirect(loginErrorPath(mapped.message, returnTo, parsed.data.email));
  }
  // Convite pendente com este e-mail ativa no primeiro acesso.
  try {
    await activatePendingInvites(createServiceRoleClient(), data.user);
  } catch {
    /* portão do Manager tenta de novo e classifica como temporario */
  }
  const state = await getManagerSessionState();
  if (state.kind === "ok") {
    redirect(returnTo ?? roleHomePath(state.manager.role));
  }
  redirect(managerLoginRedirectPath(state, returnTo) ?? loginErrorPath("session", returnTo));
}

export async function signOutManager(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = createSessionClient();
    await supabase.auth.signOut();
  }
  redirect("/manager/login");
}

/**
 * Trocar de conta (P0-3): encerra a sessão atual — ex.: conta Google
 * errada, sem vinculo — e volta ao login limpo, preservando o
 * returnTo para a pessoa cair na tela certa com a conta certa.
 */
export async function switchManagerAccount(formData: FormData): Promise<void> {
  const returnTo = validateManagerReturnTo(formData.get("returnTo"));
  if (isSupabaseConfigured()) {
    const supabase = createSessionClient();
    await supabase.auth.signOut();
  }
  redirect(returnTo ? `/manager/login?returnTo=${encodeURIComponent(returnTo)}` : "/manager/login");
}
