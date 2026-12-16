/**
 * catalog/placeholder — Sprint 3 Parte C: produto sem foto na gestão.
 *
 * Lógica PURA do placeholder digno: inicial do produto sobre fundo
 * suave determinístico (mesmo nome = mesma cor, sempre — nada de
 * cor aleatória a cada render). Tons contidos da paleta do sistema
 * (verde/creme/tinta + âmbar suave), texto escuro legível sobre
 * fundo claro: parece identidade do produto, não erro de imagem.
 * As classes são literais para o Tailwind enxergar e gerar.
 */

export interface ProductPlaceholderTone {
  /** Fundo suave do bloco. */
  background: string;
  /** Círculo da inicial. */
  circle: string;
  /** Cor da inicial (contraste alto sobre o círculo). */
  initial: string;
  /** Cor do ícone discreto. */
  icon: string;
}

export const PRODUCT_PLACEHOLDER_TONES: readonly ProductPlaceholderTone[] = [
  { background: "bg-brand-50", circle: "bg-brand-100 ring-brand-200", initial: "text-brand-800", icon: "text-brand-700" },
  { background: "bg-cream-100", circle: "bg-white ring-cream-200", initial: "text-ink-800", icon: "text-ink-500" },
  { background: "bg-amber-50", circle: "bg-amber-100 ring-amber-200", initial: "text-amber-900", icon: "text-amber-700" },
  { background: "bg-ink-50", circle: "bg-ink-100 ring-ink-200", initial: "text-ink-800", icon: "text-ink-500" },
] as const;

/** Inicial visível do produto; nome vazio vira "?" sem quebrar. */
export function productInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  // Primeira letra/número do nome (pula símbolos de abertura).
  const match = trimmed.match(/[\p{L}\p{N}]/u);
  return (match?.[0] ?? trimmed.charAt(0)).toUpperCase();
}

/** Tom determinístico pelo nome normalizado (estável entre renders). */
export function productPlaceholderTone(name: string): ProductPlaceholderTone {
  const normalized = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return PRODUCT_PLACEHOLDER_TONES[hash % PRODUCT_PLACEHOLDER_TONES.length];
}
