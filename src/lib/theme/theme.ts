/**
 * Tema claro/escuro persistente (rebrand fase 1, 2026-12-16).
 * Logica pura: a escolha salva no aparelho manda; sem escolha,
 * vale a preferencia do sistema. O script de inicializacao roda
 * antes da pintura (root layout) para não piscar tema errado.
 */
export type Theme = "light" | "dark";
export const THEME_STORAGE_KEY = "katagrowth-theme";

export function resolveTheme(stored: string | null, systemPrefersDark: boolean): Theme {
  if (stored === "light" || stored === "dark") return stored;
  return systemPrefersDark ? "dark" : "light";
}

export function nextTheme(current: Theme): Theme {
  return current === "dark" ? "light" : "dark";
}

/** Script inline pre-pintura: aplica data-theme no <html>. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme="light";}})();`;
