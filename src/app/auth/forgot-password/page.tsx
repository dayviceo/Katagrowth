"use client";

// Recuperacao de senha — passo 1: pedir o e-mail.
// Cliente usa apenas a anon key (createClient). O link do e-mail volta
// para /auth/reset-password na MESMA origem (redirectTo), entao o
// Site URL + Redirect URLs do painel do Supabase precisam listar
// https://katagrowth.pages.dev/auth/reset-password (ver checklist).
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { buildResetRedirectUrl, sanitizePostResetPath } from "@/lib/auth/password-reset";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    setMessage("");
    const next = sanitizePostResetPath(
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null,
    );
    const redirectTo = `${buildResetRedirectUrl(window.location.origin)}?next=${encodeURIComponent(next)}`;
    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (error) {
      setStatus("error");
      setMessage("Nao foi possivel enviar o e-mail agora. Confira o e-mail e tente de novo.");
      return;
    }
    // Resposta generica de proposito: nao revela se o e-mail existe.
    setStatus("sent");
    setMessage("Se esse e-mail tiver conta, um link de recuperacao foi enviado. Abra o link neste aparelho para definir a senha nova.");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
      <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.22em] text-brand-600">KataGrowth</p>
      <h1 className="kg-title">Esqueci minha senha</h1>
      <p className="mt-2 text-sm text-ink-600">
        Digita teu e-mail e a gente envia um link seguro pra definir uma senha nova.
      </p>

      {status === "sent" ? (
        <Card className="mt-6 border-brand-200 bg-brand-50">
          <p className="text-sm text-brand-900">{message}</p>
        </Card>
      ) : (
        <Card className="mt-6">
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <label className="kg-label">
              E-mail
              <Input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="voce@restaurante.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {status === "error" && <p className="text-sm text-red-700">{message}</p>}
            <Button type="submit" disabled={status === "sending" || !email.trim()}>
              {status === "sending" ? "Enviando..." : "Enviar link de recuperacao"}
            </Button>
          </form>
        </Card>
      )}

      <p className="mt-6 text-xs leading-relaxed text-ink-500">
        <Link href="/manager/login" className="underline underline-offset-4">Voltar para o login do Manager</Link>
        {" · "}
        <Link href="/master/login" className="underline underline-offset-4">Login do Master</Link>
      </p>
    </main>
  );
}
