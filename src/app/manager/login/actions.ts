"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createServiceRoleClient, createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getCurrentManager } from "@/lib/auth/manager";
import { roleHomePath } from "@/lib/auth/roles";
import { activatePendingInvites } from "@/modules/team/service";
import { mapAuthError } from "@/lib/auth/auth-errors";

const loginSchema = z.object({
  email: z.string().email("E-mail invalido"),
  password: z.string().min(1, "Senha obrigatoria"),
});

/** Login do restaurante (Supabase Auth, e-mail/senha). O vinculo ao
 * tenant e resolvido em tenant_members pelo portao (ver lib/auth/manager). */
export async function signInManager(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) {
    redirect("/manager/login?error=config");
  }
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    redirect("/manager/login?error=invalid");
  }
  const supabase = createSessionClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    const mapped = mapAuthError(error);
    redirect(
      `/manager/login?error=${encodeURIComponent(mapped.message)}&email=${encodeURIComponent(parsed.data.email)}`,
    );
  }
  // Convite pendente com este e-mail ativa no primeiro acesso.
  try {
    await activatePendingInvites(createServiceRoleClient(), data.user);
  } catch {
    /* portao do Manager tenta de novo */
  }
  const manager = await getCurrentManager();
  redirect(manager ? roleHomePath(manager.role) : "/manager");
}

export async function signOutManager(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = createSessionClient();
    await supabase.auth.signOut();
  }
  redirect("/manager/login");
}
