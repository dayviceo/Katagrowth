import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { User } from "@supabase/supabase-js";

export interface AdminSession {
  user: User;
  name: string;
}

/**
 * DAYVI MASTER - guarda de acesso (Fase 3).
 * Somente usuarios com profiles.global_role = 'platform_admin' entram.
 * Retorna null quando nao ha sessao, quando o Supabase nao esta
 * configurado, ou quando o perfil nao e platform_admin. Nunca confia em
 * dado enviado pelo cliente: o perfil e lido do banco a cada chamada.
 */
export async function getCurrentAdmin(): Promise<AdminSession | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("name, global_role")
    .eq("user_id", user.id)
    .single();
  if (!profile || profile.global_role !== "platform_admin") return null;
  return { user, name: profile.name };
}

/** Usar no topo de layouts/paginas do Master: redireciona quem nao e admin. */
export async function requirePlatformAdmin(): Promise<AdminSession> {
  if (!isSupabaseConfigured()) {
    redirect("/master/login?error=config");
  }
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/master/login?error=forbidden");
  }
  return admin;
}
