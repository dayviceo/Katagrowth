"use client";

import { useEffect, useState } from "react";

/**
 * Convite discreto para instalar o KataGrowth como aplicativo.
 * - Android/Chrome: captura o beforeinstallprompt e oferece o botão
 *   "Instalar aplicativo" (o navegador só dispara o evento quando o
 *   PWA está instalável de verdade).
 * - iOS/Safari (sem beforeinstallprompt): mostra a instrução manual
 *   "Compartilhar → Adicionar à Tela de Início".
 * - Some se já estiver instalado (display-mode: standalone) e lembra
 *   a dispensa por ~30 dias no localStorage.
 * Fica abaixo do alerta global de pedido (z-30 < z-50) e acima da
 * barra inferior do celular.
 */

export const INSTALL_DISMISS_KEY = "katagrowth:pwa-install-dismissed-at";
export const INSTALL_DISMISS_DAYS = 30;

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
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isInstalled() || recentlyDismissed()) return;

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setVisible(true);
    };
    const onAppInstalled = () => {
      setVisible(false);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    if (isIos()) {
      setShowIosHelp(true);
      setVisible(true);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now()));
    } catch {
      /* sem localStorage: só fecha nesta sessão */
    }
    setVisible(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    setDeferred(null);
    setVisible(false);
    if (choice?.outcome === "dismissed") dismiss();
  };

  return (
    <div
      role="region"
      aria-label="Instalar aplicativo KataGrowth"
      className="fixed inset-x-4 bottom-24 z-30 mx-auto max-w-md rounded-2xl border border-ink-200 bg-white p-4 shadow-pop lg:inset-x-auto lg:bottom-6 lg:right-6 lg:mx-0"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold text-ink-950">Instalar o KataGrowth</p>
          {showIosHelp && !deferred ? (
            <p className="mt-0.5 text-sm leading-relaxed text-ink-600">
              Toque em <strong>Compartilhar</strong> e depois em{" "}
              <strong>Adicionar à Tela de Início</strong> para abrir o painel como aplicativo.
            </p>
          ) : (
            <p className="mt-0.5 text-sm leading-relaxed text-ink-600">
              Abra o painel direto da tela inicial, sem procurar no navegador.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {deferred && (
              <button
                type="button"
                onClick={install}
                className="inline-flex min-h-11 items-center rounded-full bg-brand-600 px-5 text-base font-bold text-white transition-colors hover:bg-brand-700"
              >
                Instalar aplicativo
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="inline-flex min-h-11 items-center rounded-full border border-ink-200 bg-white px-5 text-base font-semibold text-ink-700 transition-colors hover:bg-cream-100"
            >
              Agora não
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Fechar convite de instalação"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-cream-100"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
