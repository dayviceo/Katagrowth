/** Variaveis de ambiente do servidor. Nenhum segredo e lido no cliente. */
export const serverEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  platformDomain: process.env.NEXT_PUBLIC_PLATFORM_DOMAIN ?? "katagrowth.com.br",
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(serverEnv.supabaseUrl && serverEnv.supabaseAnonKey);
}
