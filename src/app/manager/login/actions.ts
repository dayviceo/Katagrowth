"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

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
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    redirect("/manager/login?error=auth");
  }
  redirect("/manager");
}

export async function signOutManager(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = createSessionClient();
    await supabase.auth.signOut();
  }
  redirect("/manager/login");
}
