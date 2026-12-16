"use client";

import { useEffect } from "react";

/**
 * Registro global e discreto do service worker (PWA instalável + push).
 * Só em produção: em desenvolvimento o cache de estáticos atrapalharia
 * o hot reload. Não renderiza nada e nunca quebra a página se falhar.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
  }, []);
  return null;
}
