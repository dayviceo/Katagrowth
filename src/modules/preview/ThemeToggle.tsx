"use client";
import { useEffect, useState } from "react";
/** Alternador claro/escuro do piloto: grava no aparelho e aplica
 * data-theme no ancestral .pv-wrap (CSS respeita o atributo). */
export default function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const saved = localStorage.getItem("pv-theme");
    const isDark = saved ? saved === "dark"
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
    setDark(isDark);
    document.querySelector(".pv-wrap")?.setAttribute("data-theme", isDark ? "dark" : "light");
  }, []);
  return <button type="button" className="pv-theme" aria-label="Alternar tema claro/escuro"
    onClick={() => {
      const next = !dark; setDark(next);
      localStorage.setItem("pv-theme", next ? "dark" : "light");
      document.querySelector(".pv-wrap")?.setAttribute("data-theme", next ? "dark" : "light");
    }}>{dark ? "☀ Claro" : "☾ Escuro"}</button>;
}
