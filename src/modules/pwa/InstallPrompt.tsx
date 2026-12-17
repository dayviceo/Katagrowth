"use client";

import { useEffect, useState } from "react";

/**
 * Convite discreto para instalar o KataGrowth como aplicativo.
 * - Android/Chrome: captura o beforeinstallprompt e oferece o botão
 *   "Instalar" (o navegador só dispara o evento quando o PWA está
 *   instalável de verdade).
 * - iOS/Safari (sem beforeinstallprompt): mostra a instrução manual
 *   "Compartilhar → Adicionar à Tela de Início".
 * - Some se já estiver instalado (display-mode: standalone) e lembra
 *   a dispensa por ~30 dias no localStorage.
 *
 * Sprint UX/UI mobile (Parte A): faixa compacta logo acima da barra
 * inferior (respeitando a safe-area), que só aparece alguns segundos
 * depois de abrir — nunca cobre a função principal na chegada.
 * Dispensável no X (alvo de 44px). Fica abaixo do alerta global de
 * pedido (z-30 < z-50) e da folha "Mais" (z-40).
 */

export const INSTALL_DISMISS_KEY = "katagrowth:pwa-install-dismissed-at";
export const INSTALL_DISMISS_DAYS = 30;
/** Espera antes de aparecer: a tela de trabalho vem primeiro. */
export const INSTALL_SHOW_DELAY_MS = 3500;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function recentlyDismissed(): boolean {
  try {
    const raw = window.localStorage.getItem(INSTALL_DISMISS_KEY);
    if (!raw) return false;
    const at = Number.parseInt(raw, 10);
    if (!Number.isFinite(at)) return false;
    return Date.now() - at < INSTALL_DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function isInstalled(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  /* iOS Safari expõe navigator.standalone quando aberto pela tela inicial. */
  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isInstalled() || recentlyDismissed()) return;

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDismissed(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    if (isIos()) setShowIosHelp(true);
    const timer = window.setTimeout(() => setReady(true), INSTALL_SHOW_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const visible = ready && !dismissed && (deferred !== null || showIosHelp);
  if (!visible) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()));
    } catch {
      /* sem localStorage: só fecha nesta sessão */
    }
    setDismissed(true);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    setDeferred(null);
    setDismissed(true);
    if (choice?.outcome === "dismissed") dismiss();
  };

  return (
    <div
      role="region"
      aria-label="Instalar aplicativo KataGrowth"
      className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)] p-3 shadow-pop lg:inset-x-auto lg:bottom-6 lg:right-6 lg:mx-0 lg:w-[22rem]"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-[var(--kg-text)]">Instalar o KataGrowth</p>
          {showIosHelp && !deferred ? (
            <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-[var(--kg-muted)]">
              Toque em <strong>Compartilhar</strong> e depois em{" "}
              <strong>Adicionar à Tela de Início</strong>.
            </p>
          ) : (
            <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-[var(--kg-muted)]">
              Abra o painel direto da tela inicial.
            </p>
          )}
        </div>
        {deferred && (
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-[var(--kg-primary)] px-4 text-sm font-bold text-white transition-colors hover:bg-[var(--kg-primary-hover)]"
          >
            Instalar
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Fechar convite de instalação"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--kg-faint)] transition-colors hover:bg-[var(--kg-surface-2)]"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
