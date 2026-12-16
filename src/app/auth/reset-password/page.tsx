"use client";

// Recuperacao de senha — passo 2: definir a senha nova.
// O link do e-mail chega aqui com a sessao de recuperacao (fluxo PKCE
// via ?code= ou hash #access_token). Trocamos o code quando presente,
// ouvimos o evento PASSWORD_RECOVERY e so entao liberamos o formulario.
// Nunca mostramos a senha digitada em lugar nenhum.
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { sanitizePostResetPath, validateNewPassword } from "@/lib/auth/password-reset";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizePostResetPath(searchParams.get("next"));
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });

    (async () => {
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        if (!exchangeError) setReady(true);
        else setError("Esse link de recuperacao nao vale mais. Pede um novo em Esqueci minha senha.");
        return;
      }
      // Fluxo por hash (#access_token=...): o cliente da sessao ao carregar.
      const { data } = await supabase.auth.getSession();
      if (active && data.session) setReady(true);
    })();

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateNewPassword(password, confirmation);
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    setSaving(true);
    setError("");
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setSaving(false);
      setError("Nao foi possivel salvar a senha nova. O link pode ter expirado — pede um novo.");
      return;
    }
    await supabase.auth.signOut();
    router.replace(`${nextPath}?message=password-updated`);
  }

  if (!ready) {
    return (
      <Card className="mt-6">
        <p className="text-sm text-ink-700">
          {error || "Conferindo o link de recuperacao..."}
        </p>
        {error && (
          <p className="mt-3 text-sm">
            <a href="/auth/forgot-password" className="underline underline-offset-4">Pedir um link novo</a>
          </p>
        )}
      </Card>
    );
  }

  return (
    <Card className="mt-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className="kg-label">
          Senha nova
          <Input
            name="password"
            type="password"
            required
            autoComplete="new-password"
            placeholder="Pelo menos 8 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="kg-label">
          Confirmar senha nova
          <Input
            name="confirmation"
            type="password"
            required
            autoComplete="new-password"
            placeholder="Repete a senha nova"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <Button type="submit" disabled={saving}>
          {saving ? "Salvando..." : "Salvar senha nova"}
        </Button>
      </form>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
      <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-brand-600">KataGrowth</p>
      <h1 className="kg-title">Definir senha nova</h1>
      <p className="mt-2 text-sm text-ink-600">
        Escolhe uma senha que tu vai lembrar e salva ela no gerenciador do celular.
      </p>
      <Suspense fallback={<Card className="mt-6"><p className="text-sm text-ink-700">Carregando...</p></Card>}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
