/**
 * Sons da interface (redesign v0.38): WebAudio sintetizado, sem
 * arquivo externo. Preferência do aparelho em localStorage:
 * "katagrowth-sound" = "on" | "off" (padrão: ligado para alertas
 * operacionais; toques de interface só após interação do usuário,
 * como o navegador exige). Mudo persistido vale para todos os sons.
 */
export const SOUND_STORAGE_KEY = "katagrowth-sound";

export function soundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, on ? "on" : "off");
  } catch {
    /* vale só nesta sessão */
  }
  window.dispatchEvent(new CustomEvent("katagrowth-sound", { detail: on }));
}

let ctx: AudioContext | null = null;

function tone(freq: number, at: number, dur: number, gainValue: number, type: OscillatorType = "sine") {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(gainValue, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

export type UiSound = "tap" | "success" | "alert" | "ready";

/** Toca um som curto e suave; silencioso se mudo ou bloqueado. */
export function playUiSound(kind: UiSound): void {
  if (typeof window === "undefined" || !soundEnabled()) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const t = ctx.currentTime;
    if (kind === "tap") tone(660, t, 0.09, 0.04);
    else if (kind === "success") { tone(784, t, 0.16, 0.06); tone(1047, t + 0.09, 0.22, 0.06); }
    else if (kind === "ready") { tone(880, t, 0.18, 0.07); tone(1175, t + 0.14, 0.26, 0.07); }
    else { tone(880, t, 0.28, 0.1, "triangle"); tone(1175, t + 0.3, 0.32, 0.1, "triangle"); }
  } catch {
    /* autoplay bloqueado: visual/vibração seguem */
  }
}
