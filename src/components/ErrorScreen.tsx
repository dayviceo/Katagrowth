"use client";

/**
 * Tela de erro recuperavel (P0-2, video 2026-12-16): nenhuma falha
 * vira a tela padrão em ingles do Next nem tela branca em operação.
 * Minimalista, pt-BR, sem jargao: explica em uma frase, oferece
 * "Tentar de novo" (reset do trecho que falhou) e um caminho de
 * volta. O erro vai para o console com o código (digest) para
 * diagnostico — a tela mostra o código discreto para o suporte.
 */
import { useEffect, useState } from "react";

export interface ErrorScreenProps {
  /** Ausente na tela de "página não encontrada" (not-found). */
  error?: Error & { digest?: string };
  /** Sem reset, o botão "Tentar de novo" não aparece. */
  reset?: () => void;
  title: string;
  description: string;
  /** Caminho de volta; sem ele, deduz da tela atual. */
  backHref?: string;
  backLabel?: string;
  /** Segundo caminho opcional (ex.: painel, a partir do not-found). */
  extraHref?: string;
  extraLabel?: string;
  /**
   * Acompanhamento do pedido: se houver cardápio salvo neste aparelho
   * (último cardápio aberto), voltar para ele; senao, início.
   */
  savedMenuBack?: boolean;
}

const LAST_MENU_PREFIX = "katagrowth-last-menu-";

function savedMenuPath(): string | null {
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(LAST_MENU_PREFIX)) continue;
      const value = window.localStorage.getItem(key);
      if (value && value.startsWith("/menu/") && !value.startsWith("//") && !value.includes("\\")) {
        return value.slice(0, 500);
      }
    }
  } catch {
    /* armazenamento indisponível: volta ao início */
  }
  return null;
}

function defaultBack(pathname: string): { href: string; label: string } {
  if (pathname === "/manager" || pathname.startsWith("/manager/")) {
    return { href: "/manager", label: "Voltar ao painel" };
  }
  if (pathname.startsWith("/menu/")) {
    const domain = pathname.split("/")[2];
    if (domain) return { href: `/menu/${domain}`, label: "Voltar ao cardápio" };
  }
  return { href: "/", label: "Voltar ao início" };
}

export function ErrorScreen({
  error,
  reset,
  title,
  description,
  backHref,
  backLabel,
  extraHref,
  extraLabel,
  savedMenuBack = false,
}: ErrorScreenProps) {
  const [back, setBack] = useState<{ href: string; label: string }>(() => {
    if (backHref) return { href: backHref, label: backLabel ?? "Voltar" };
    if (typeof window !== "undefined") return defaultBack(window.location.pathname);
    return { href: "/", label: "Voltar ao início" };
  });

  useEffect(() => {
    if (!error) return;
    console.error("[KataGrowth] Erro de tela", {
      digest: error.digest ?? null,
      message: error.message,
      name: error.name,
    });
  }, [error]);

  useEffect(() => {
    if (savedMenuBack) {
      const menu = savedMenuPath();
      if (menu) {
        setBack({ href: menu, label: "Voltar ao cardápio" });
        return;
      }
    }
    if (!backHref) setBack(defaultBack(window.location.pathname));
  }, [backHref, savedMenuBack]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[var(--kg-surface-2)] px-5 py-12">
      <section
        role="alert"
        className="w-full max-w-md rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] p-6 text-center shadow-soft sm:p-8"
      >
        <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--kg-on-primary-soft)]">KataGrowth</p>
        <h1 className="kg-title mt-3">{title}</h1>
        <p className="mt-2 text-base leading-relaxed text-[var(--kg-muted)]">{description}</p>
        <div className="mt-6 flex flex-col gap-3">
          {reset && (
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--kg-primary)] px-5 py-3 text-base font-bold text-[var(--kg-on-primary)] transition-colors hover:bg-[var(--kg-primary-hover)] active:scale-[0.99]"
            >
              Tentar de novo
            </button>
          )}
          <a
            href={back.href}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-5 py-3 text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)]"
          >
            {back.label}
          </a>
          {extraHref && (
            <a
              href={extraHref}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-[var(--kg-border)] bg-[var(--kg-surface)] px-5 py-3 text-base font-bold text-[var(--kg-text)] transition-colors hover:bg-[var(--kg-surface-2)]"
            >
              {extraLabel ?? "Continuar"}
            </a>
          )}
        </div>
        {error?.digest && (
          <p className="mt-5 text-sm text-[var(--kg-muted)]">
            Se precisar de ajuda, informe este código:{" "}
            <span className="font-semibold text-[var(--kg-text)]">{error.digest}</span>
          </p>
        )}
      </section>
    </main>
  );
}
