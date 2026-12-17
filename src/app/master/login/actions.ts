"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { guardFormRequest } from "@/lib/security/request-guard";
import { RATE_LIMITS } from "@/lib/security/rate-limit";

const loginSchema = z.object({
  email: z.string().email("E-mail inválido"),
  password: z.string().min(1, "Senha obrigatória"),
});

/** Login do operador da plataforma (Supabase Auth, e-mail/senha). */
export async function signIn(formData: FormData): Promise<void> {
  const guard = await guardFormRequest(formData, "login-master", RATE_LIMITS.login);
  if (!guard.ok) redirect(`/master/login?error=${guard.kind}`);
  if (!isSupabaseConfigured()) {
    redirect("/master/login?error=config");
  }
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    redirect("/master/login?error=invalid");
  }
  const supabase = createSessionClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    redirect("/master/login?error=auth");
  }
  redirect("/master");
}

export async function signOut(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = createSessionClient();
    await supabase.auth.signOut();
  }
  redirect("/master/login");
}
