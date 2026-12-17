"use client";

/**
 * Montado só no formulário da home (HomeLeadForm): dispara
 * home_viewed uma vez e instala a captura de erros sanitizada.
 * Sem NEXT_PUBLIC_POSTHOG_KEY, não faz nada (nem listener instala).
 * Não renderiza nada — zero poluição visual na home.
 */
import { useEffect } from "react";
import { captureHomeViewedOnce, installErrorCapture } from "./client";

export function AnalyticsHome() {
  useEffect(() => {
    captureHomeViewedOnce();
    installErrorCapture();
  }, []);
  return null;
}
