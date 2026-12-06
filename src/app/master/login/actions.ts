"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

const loginSchema = z.object({
  email: z.string().email("E-mail invalido"),
  password: z.string().min(1, "Senha obrigatoria"),
});

/** Login do operador da plataforma (Supabase Auth, e-mail/senha). */
export async function signIn(formData: FormData): Promise<void> {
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
