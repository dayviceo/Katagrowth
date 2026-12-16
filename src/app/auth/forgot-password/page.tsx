"use client";

// Recuperação de senha — passo 1 de 2: pedir o e-mail.
// Porta de recuperação: acento azul-céu e indicador de progresso,
// igual no passo 2 (reset-password), para a pessoa saber onde está.
// Cliente usa apenas a anon key (createClient). O link do e-mail volta
// para /auth/reset-password na MESMA origem (redirectTo), então o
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
      setMessage("Não foi possível enviar o e-mail agora. Confira o e-mail e tente de novo.");
      return;
    }
    // Resposta genérica de propósito: não revela se o e-mail existe.
    setStatus("sent");
    setMessage("Se esse e-mail tiver conta, um link de recuperação foi enviado. Abra o link neste aparelho para definir a senha nova.");
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f2f8fd]">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(520px 280px at 100% -10%, rgb(2 132 199 / .16), transparent 65%), radial-gradient(420px 240px at -10% 105%, rgb(34 163 95 / .10), transparent 60%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-md animate-fade-up flex-col justify-center px-5 py-12">
        <p className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-glow" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] fill-current">
              <path d="M5 3h3.4v7.2L15.6 3h4.1l-7.4 8.2L20 21h-4.3l-5.6-7.4-1.7 1.9V21H5V3Z" />
            </svg>
          </span>
          <span className="text-base font-extrabold tracking-tight text-ink-950">
            Kata<span className="text-brand-600">Growth</span>
          </span>
          <span className="ml-auto inline-flex rounded-full bg-sky-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-sky-800">
            Recuperação
          </span>
        </p>

        <div className="mt-9" aria-label="Passo 1 de 2">
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="h-2 flex-1 rounded-full bg-sky-600" />
            <span className="h-2 flex-1 rounded-full bg-sky-100" />
          </div>
          <p className="mt-2 text-xs font-bold uppercase tracking-wide text-sky-700">
            Passo 1 de 2 · pedir o link
          </p>
        </div>

        <span className="mt-6 flex h-14 w-14 items-center justify-center rounded-[20px] bg-sky-600 text-white shadow-soft" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current">
            <path d="M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5Zm2 2v.4l7 4.4 7-4.4V7H5Z" />
          </svg>
        </span>
        <h1 className="kg-title mt-4">Esqueci minha senha</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          Digite seu e-mail e a gente envia um link seguro para definir uma senha nova.
        </p>

        {status === "sent" ? (
          <Card className="mt-6 border-brand-200 bg-brand-50" >
            <p className="flex items-start gap-3 text-sm leading-relaxed text-brand-900" role="status">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                  <path d="m5 13 4 4L19 7" />
                </svg>
              </span>
              {message}
            </p>
            <p className="mt-3 text-xs leading-relaxed text-brand-800">
              Não chegou em alguns minutos? Confira a caixa de spam antes de pedir outro link.
            </p>
          </Card>
        ) : (
          <Card className="mt-6 border-sky-100">
            <form onSubmit={onSubmit} className="flex flex-col gap-4">
              <label className="kg-label">
                E-mail da sua conta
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
              {status === "error" && (
                <p className="kg-alert-error" role="alert">{message}</p>
              )}
              <Button
                type="submit"
                disabled={status === "sending" || !email.trim()}
                className="min-h-12 w-full bg-gradient-to-b from-sky-500 to-sky-700 text-base shadow-soft hover:from-sky-400 hover:to-sky-700"
              >
                {status === "sending" ? "Enviando…" : "Enviar link de recuperação"}
              </Button>
              <p className="text-center text-xs leading-relaxed text-ink-500">
                O link vale por tempo limitado e só funciona uma vez.
              </p>
            </form>
          </Card>
        )}

        <p className="mt-6 text-center text-sm text-ink-600">
          Lembrou a senha?{" "}
          <Link href="/manager/login" className="font-bold text-sky-700 underline-offset-4 hover:underline">
            Voltar para o login do Manager
          </Link>
          <span className="mx-2 text-ink-300" aria-hidden="true">·</span>
          <Link href="/master/login" className="font-semibold text-ink-700 underline-offset-4 hover:underline">
            Login do Master
          </Link>
        </p>
      </div>
    </main>
  );
}
