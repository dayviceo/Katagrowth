import { productInitial, productPlaceholderTone } from "@/modules/catalog/placeholder";

/**
 * Placeholder de produto sem foto (gestão) — Sprint 3 Parte C.
 * Inicial dentro de círculo suave + ícone discreto de talheres:
 * identidade provisória do produto, nunca cara de imagem quebrada.
 * Decorativo (aria-hidden): o nome do produto está ao lado, em texto.
 * Usado onde o produto aparece sem foto na gestão (lista do
 * catálogo e detalhe do produto) para ficar consistente.
 */
export function ProductPhotoPlaceholder({
  name,
  className = "h-28",
  initialClassName = "h-16 w-16 text-3xl",
}: {
  name: string;
  className?: string;
  initialClassName?: string;
}) {
  const tone = productPlaceholderTone(name);
  return (
    <div
      aria-hidden="true"
      className={`relative flex items-center justify-center overflow-hidden ${tone.background} ${className}`}
    >
      <span
        className={`flex items-center justify-center rounded-full font-extrabold tracking-tight ring-1 ${tone.circle} ${tone.initial} ${initialClassName}`}
      >
        {productInitial(name)}
      </span>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`absolute bottom-2.5 right-3 h-5 w-5 opacity-70 ${tone.icon}`}
      >
        <path d="M7 3v7" />
        <path d="M4.5 3v4a2.5 2.5 0 0 0 5 0V3" />
        <path d="M7 10v11" />
        <path d="M17 3c-1.7 1.2-2.5 3.4-2.5 6 0 2 .8 3 2.5 3v9" />
        <path d="M17 3v9" />
      </svg>
    </div>
  );
}
