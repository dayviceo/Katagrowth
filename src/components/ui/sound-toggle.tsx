"use client";

import { useEffect, useState } from "react";
import { playUiSound, setSoundEnabled, soundEnabled } from "@/lib/sound";

/**
 * Liga/desliga os sons do aparelho (alertas e toques da interface).
 * Preferência persistida em localStorage; ao ligar, toca a amostra
 * para a pessoa ouvir o volume real antes de confiar no alerta.
 */
export function SoundToggle({ className = "" }: { className?: string }) {
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    setOn(soundEnabled());
    const sync = (e: Event) => setOn(Boolean((e as CustomEvent).detail));
    window.addEventListener("katagrowth-sound", sync);
    return () => window.removeEventListener("katagrowth-sound", sync);
  }, []);

  function toggle() {
    const next = !(on ?? true);
    setSoundEnabled(next);
    setOn(next);
    if (next) playUiSound("ready");
  }

  const enabled = on ?? true;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      aria-label={enabled ? "Sons ligados. Desligar sons" : "Sons desligados. Ligar sons"}
      title={enabled ? "Desligar sons" : "Ligar sons"}
      className={`kg-theme-toggle ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        {enabled ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.4 5.6a9 9 0 0 1 0 12.8" /> : <path d="m16 9 6 6m0-6-6 6" />}
      </svg>
      <span className="hidden sm:inline">{enabled ? "Som" : "Mudo"}</span>
    </button>
  );
}
