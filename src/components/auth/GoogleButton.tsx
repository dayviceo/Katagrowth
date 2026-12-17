"use client";

/**
 * Entrar com Google (Supabase OAuth). Gratuito, mas o provedor precisa
 * estar LIGADO no Supabase (Authentication > Providers > Google) com
 * as credenciais do Google Cloud — passo do dono, documentado no
 * relatório. Se estiver desligado, o erro vira mensagem honesta na
 * tela (nada de botão morto silencioso).
 */
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError } from "@/lib/auth/auth-errors";

export function GoogleButton({
  next,
  label = "Entrar com Google",
}: {
  /** Caminho interno pos-login (ex.: /manager, /convite/TOKEN, /menu/slug). */
  next: string;
  label?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signIn() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/manager";
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
        },
      });
      if (oauthError) {
        setError(mapAuthError(oauthError).message);
        setLoading(false);
      }
      // Sem erro, o navegador redireciona para o Google.
    } catch (e) {
      setError(mapAuthError(e instanceof Error ? e.message : null).message);
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={signIn}
        disabled={loading}
        className="kg-btn-secondary flex min-h-12 w-full items-center justify-center gap-2.5 rounded-[10px] px-4 py-3 text-base font-bold active:scale-[0.99] disabled:opacity-60"
      >
        {loading ? (
          <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--kg-border-strong)] border-t-[var(--kg-primary)]" />
        ) : (
          <span aria-hidden className="kg-active flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-base font-extrabold">G</span>
        )}
        {loading ? "Abrindo o Google..." : label}
      </button>
      {error && (
        <p role="alert" className="kg-alert-error">
          {error}
        </p>
      )}
    </div>
  );
}
