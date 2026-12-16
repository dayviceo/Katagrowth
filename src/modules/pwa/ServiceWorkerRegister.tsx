"use client";

import { useEffect } from "react";

/**
 * Registro global e discreto do service worker (PWA instalável + push).
 * Só em produção: em desenvolvimento o cache de estáticos atrapalharia
 * o hot reload. Não renderiza nada e nunca quebra a página se falhar.
 *
 * Sprint 2 Confiança P1 (Parte B) — CSS novo não pode ficar preso:
 * - updateViaCache "none": o sw.js é buscado fora do cache HTTP, então
 *   uma versão nova é percebida na hora, não quando o cache expirar.
 * - registration.update() ao abrir e ao voltar para a aba (no máximo
 *   1x/min): aba de cozinha/TV aberta há dias percebe o deploy novo
 *   sem ninguém precisar recarregar na mão.
 * - Se um service worker novo assume o controle numa tela de operação
 *   (cozinha/pedidos/garçom/entregas — sem formulário sendo digitado),
 *   a página recarrega uma vez para pegar o CSS/JS novo junto. Nas
 *   outras telas nada recarrega sozinho: a próxima navegação já vem
 *   com os assets novos.
 */
const OPERATION_PATHS = ["/manager/kitchen", "/manager/orders", "/manager/waiter", "/manager/courier"];
const RELOAD_GUARD_KEY = "katagrowth:sw-reload-at";
const UPDATE_MIN_INTERVAL_MS = 60000;

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let lastUpdateCheck = 0;
    let registration: ServiceWorkerRegistration | null = null;

    const checkForUpdate = () => {
      const now = Date.now();
      if (!registration || now - lastUpdateCheck < UPDATE_MIN_INTERVAL_MS) return;
      lastUpdateCheck = now;
      registration.update().catch(() => null);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") checkForUpdate();
    };

    const onControllerChange = () => {
      if (!hadController) return; // primeira instalação: nada para trocar
      if (!OPERATION_PATHS.some((path) => window.location.pathname.startsWith(path))) return;
      try {
        const lastReload = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) ?? 0);
        if (Date.now() - lastReload < UPDATE_MIN_INTERVAL_MS) return;
        window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      } catch {
        /* sem storage: segue sem trava, controllerchange é evento único */
      }
      window.location.reload();
    };

    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        registration = reg;
        lastUpdateCheck = Date.now();
        reg.update().catch(() => null);
      })
      .catch(() => null);

    document.addEventListener("visibilitychange", onVisibilityChange);
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);
  return null;
}
