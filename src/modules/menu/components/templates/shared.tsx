"use client";

/**
 * FOOD MENU — peças compartilhadas dos 4 templates (Fase 6).
 * Busca, chips, contatos, rodapé, foto e selos são os mesmos em todos
 * os templates: o que muda é o layout, a hierarquia, a grade e o
 * tratamento da foto (ver minimal.tsx, premium.tsx, fastFood.tsx e
 * natural.tsx). `tone="dark"` adapta as peças ao template Premium
 * (fundo escuro); a cor do restaurante manda nos destaques, sempre na
 * variante com contraste garantido (--menu-primary-strong/on-dark). Nenhuma peça aqui cria ação de pedido
 * além do botão Pedir (FOOD ORDER).
 */
import { useEffect, useRef, useState } from "react";
import type { MenuCategoryWithProducts, MenuData, MenuProduct, MenuSettings } from "@/modules/menu/types";
import {
  MENU_PLATFORM_CREDIT,
  buildInstagramUrl,
  buildWhatsAppUrl,
  normalizeExternalUrl,
} from "@/modules/menu/helpers";
import { categoryAnchorId, type MenuViewMode } from "@/modules/orders/customer";

/** Props que todo template recebe do MenuBrowser (busca já filtrada). */
export interface TemplateProps {
  data: MenuData;
  /** Categorias após o filtro da busca (vazias somem). */
  categories: MenuCategoryWithProducts[];
  query: string;
  onQueryChange: (query: string) => void;
  /** Abre o modal de pedido do produto (FOOD ORDER). */
  onAddProduct: (product: MenuProduct) => void;
  /** Restaurante aceitando pedidos (config do Manager). */
  orderingEnabled: boolean;
  /** Visualização escolhida pelo cliente: lista ou grade. */
  viewMode: MenuViewMode;
  onViewModeChange: (mode: MenuViewMode) => void;
}

export type MenuTone = "light" | "dark";

/**
 * Largura do cardápio público (auditoria comercial 2026-12-16):
 * celular igual ao de antes (teto 672px, que em 320–480 nem aparece);
 * tablet aproveita a tela (768px em md), desktop abre para 1024px
 * (lg) e 1152px (xl) com grade/lista em mais colunas nos templates —
 * o texto de cada produto continua em coluna curta, sem esticar.
 * Cabeçalho, corpo, contatos, rodapé e barra de conta usam a mesma
 * largura para alinhar. Sem rolagem horizontal: teto sempre com
 * padding lateral do template.
 */
export const MENU_CONTAINER_CLASS =
  "mx-auto w-full max-w-2xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl";


/**
 * Botão de pedir: só para item disponível e pedidos abertos.
 * `solid` = preenchido na cor do restaurante (Premium/Fast/Natural);
 * `outline` = contorno editorial (Minimal).
 */
export function AddToCartButton({
  product,
  orderingEnabled,
  onAddProduct,
  className = "",
  variant = "solid",
}: {
  product: MenuProduct;
  orderingEnabled: boolean;
  onAddProduct: (product: MenuProduct) => void;
  className?: string;
  variant?: "solid" | "outline";
}) {
  if (!product.is_available || !orderingEnabled) return null;
  const style =
    variant === "outline"
      ? "border-2 border-[var(--menu-primary-strong,#146c3e)] bg-white text-[var(--menu-primary-strong,#146c3e)] hover:bg-[var(--menu-primary-strong,#146c3e)] hover:text-white"
      : "border border-white/50 bg-[var(--menu-primary-strong,#146c3e)] text-white shadow-soft";
  return (
    <button
      type="button"
      onClick={() => onAddProduct(product)}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full py-2 pl-4 pr-2 text-sm font-bold transition-colors active:scale-95 ${style} ${className}`}
      aria-label={`Pedir ${product.name}`}
    >
      Pedir
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full text-base leading-none ${
          variant === "outline" ? "bg-[color-mix(in_srgb,var(--menu-primary)_12%,transparent)]" : "bg-white text-ink-950"
        }`}
        aria-hidden="true"
      >
        +
      </span>
    </button>
  );
}

export function MenuSearchInput({
  query,
  onQueryChange,
  tone = "light",
}: {
  query: string;
  onQueryChange: (q: string) => void;
  tone?: MenuTone;
}) {
  const dark = tone === "dark";
  return (
    <label className="relative block">
      <span className="sr-only">Buscar no cardápio</span>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className={`pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 ${dark ? "text-ink-200" : "text-ink-600"}`}
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Buscar no cardápio…"
        className={`min-h-11 w-full rounded-full py-2.5 pl-11 pr-4 text-base outline-none focus:ring-2 ${
          dark
            ? "border border-ink-600 bg-ink-900 text-white placeholder:text-ink-200 focus:border-[var(--menu-primary-on-dark,#ffffff)] focus:ring-[var(--menu-primary-on-dark,#ffffff)]"
            : "border border-ink-300 bg-white text-ink-950 placeholder:text-ink-600 focus:border-[var(--menu-primary-strong,#146c3e)] focus:ring-[var(--menu-primary-strong,#146c3e)]"
        }`}
      />
    </label>
  );
}

/**
 * Barra fixa do cardápio (UX 2026-12-15): busca acessível, chips de
 * categoria com rolagem horizontal (tocar rola até a seção; a seção
 * visível fica destacada) e alternância lista/grade do cliente.
 * Fica sticky abaixo da faixa de mesa quando houver (--menu-sticky-top
 * definido pelo MenuBrowser). Sem rolagem infinita desorganizada:
 * o cliente sempre sabe onde está e pula direto para a categoria.
 */
export function MenuToolbar({
  categories,
  query,
  onQueryChange,
  viewMode,
  onViewModeChange,
  tone = "light",
}: {
  categories: MenuCategoryWithProducts[];
  query: string;
  onQueryChange: (q: string) => void;
  viewMode: MenuViewMode;
  onViewModeChange: (mode: MenuViewMode) => void;
  tone?: MenuTone;
}) {
  const dark = tone === "dark";
  const [activeId, setActiveId] = useState<string | null>(categories[0]?.id ?? null);
  const chipsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sections = categories
      .map((c) => document.getElementById(categoryAnchorId(c.id)))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id.replace("categoria-", ""));
          }
        }
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [categories]);

  useEffect(() => {
    if (!activeId) return;
    chipsRef.current
      ?.querySelector(`[data-category-chip="${activeId}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [activeId]);

  function goToCategory(id: string) {
    setActiveId(id);
    document
      .getElementById(categoryAnchorId(id))
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div
      className={`sticky z-30 -mx-4 px-4 pb-2.5 pt-3 ${
        dark ? "border-b border-ink-700 bg-ink-950" : "border-b border-ink-200 bg-white"
      }`}
      style={{ top: "var(--menu-sticky-top, 0px)" }}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 lg:max-w-xl">
          <MenuSearchInput query={query} onQueryChange={onQueryChange} tone={tone} />
        </div>
        <div
          className={`flex shrink-0 overflow-hidden rounded-full border ${dark ? "border-ink-600" : "border-ink-300"}`}
          role="group"
          aria-label="Visualização do cardápio"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("list")}
            aria-pressed={viewMode === "list"}
            className={`min-h-11 px-3.5 py-2.5 text-sm font-bold transition-colors ${
              viewMode === "list"
                ? "bg-[var(--menu-primary-strong,#146c3e)] text-white"
                : dark
                  ? "bg-ink-900 text-ink-100"
                  : "bg-white text-ink-800"
            }`}
          >
            Lista
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            aria-pressed={viewMode === "grid"}
            className={`min-h-11 px-3.5 py-2.5 text-sm font-bold transition-colors ${
              viewMode === "grid"
                ? "bg-[var(--menu-primary-strong,#146c3e)] text-white"
                : dark
                  ? "bg-ink-900 text-ink-100"
                  : "bg-white text-ink-800"
            }`}
          >
            Grade
          </button>
        </div>
      </div>
      {categories.length > 1 && (
        <div
          ref={chipsRef}
          className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="navigation"
          aria-label="Categorias do cardápio"
        >
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              data-category-chip={category.id}
              onClick={() => goToCategory(category.id)}
              aria-current={activeId === category.id ? "true" : undefined}
              className={`min-h-11 max-w-[75vw] shrink-0 truncate rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                activeId === category.id
                  ? "border-[var(--menu-primary-strong,#146c3e)] bg-[var(--menu-primary-strong,#146c3e)] text-white shadow-soft"
                  : dark
                    ? "border-ink-600 bg-ink-900 text-ink-100"
                    : "border-ink-300 bg-white text-ink-800"
              }`}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmptyMenuNotice({ tone = "light" }: { tone?: MenuTone }) {
  return (
    <div
      className={`rounded-2xl border border-dashed px-5 py-8 text-center ${
        tone === "dark" ? "border-ink-600 bg-ink-900 text-ink-100" : "border-ink-300 bg-white text-ink-700"
      }`}
    >
      <p className="text-base font-bold">Cardápio em preparação</p>
      <p className="mt-1.5 text-sm leading-relaxed">
        Este restaurante ainda não publicou itens no cardápio. Volte em breve.
      </p>
    </div>
  );
}

export function NoResultsNotice({ query, tone = "light" }: { query: string; tone?: MenuTone }) {
  return (
    <div
      className={`mt-6 rounded-2xl border border-dashed px-5 py-8 text-center ${
        tone === "dark" ? "border-ink-600 bg-ink-900 text-ink-100" : "border-ink-300 bg-white text-ink-700"
      }`}
      role="status"
    >
      <p className="text-base font-bold">Nada por aqui</p>
      <p className="mt-1.5 text-sm leading-relaxed">
        Nenhum item encontrado para &ldquo;{query}&rdquo;. Tente outra palavra ou limpe a busca.
      </p>
    </div>
  );
}

/**
 * Marca do restaurante no topo do cardápio: a logo real dele quando
 * existe; sem logo enviada, monograma com a inicial do nome na cor do
 * restaurante (contraste calculado) — nunca logo da plataforma nem
 * imagem inventada. `onPrimary` adapta ao cabeçalho chapado do Fast
 * Food (fundo branco, inicial na cor do restaurante).
 */
export function RestaurantLogo({
  logoUrl,
  restaurantName,
  className,
  imgClassName = "",
  textClassName = "text-2xl",
  onPrimary = false,
}: {
  logoUrl: string | null | undefined;
  restaurantName: string;
  className: string;
  /** Fundo só da foto real (o monograma usa a cor do restaurante). */
  imgClassName?: string;
  textClassName?: string;
  onPrimary?: boolean;
}) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt={`Logo de ${restaurantName}`} className={`${className} ${imgClassName} object-cover`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} ${textClassName} flex items-center justify-center font-extrabold ${
        onPrimary
          ? "bg-white text-[var(--menu-primary-strong,#146c3e)]"
          : "bg-[var(--menu-primary-strong,#146c3e)] text-white"
      }`}
    >
      {restaurantName.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/**
 * Foto do produto (primeira imagem aprovada) ou bloco "Sem foto".
 * Nunca imagem gerada ou falsa: sem foto aprovada, bloco neutro e
 * COMPACTO (emptyClassName, ver emptyPhotoClass: altura contida em
 * lista e grade) com ícone e texto discretos — placeholder gigante
 * não pode ocupar a tela do celular nem empurrar o cardápio.
 */
export function ProductPhoto({
  product,
  className,
  emptyClassName,
  tone = "light",
}: {
  product: MenuProduct;
  className: string;
  emptyClassName?: string;
  tone?: MenuTone;
}) {
  if (product.image_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={product.image_url} alt={product.name} loading="lazy" className={`${className} object-cover`} />;
  }
  return (
    <div
      data-empty-photo="compact"
      className={`${emptyClassName ?? className} flex flex-col items-center justify-center gap-0.5 px-1 text-center text-xs font-semibold leading-tight ${
        tone === "dark" ? "bg-ink-800 text-ink-100" : "bg-cream-100 text-ink-700"
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0 opacity-70"
        aria-hidden="true"
      >
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <circle cx="8.5" cy="10" r="1.5" />
        <path d="m21 15-4.5-4.5L9 18" />
      </svg>
      Sem foto
    </div>
  );
}

/** Selos do produto: Destaque e Indisponível (sempre texto, nunca ação). */
export function ProductBadges({ product, tone = "light" }: { product: MenuProduct; tone?: MenuTone }) {
  return (
    <>
      {product.is_featured && (
        <span className="max-w-full break-words rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-center text-xs font-extrabold uppercase tracking-wide text-amber-900">
          Destaque
        </span>
      )}
      {!product.is_available && (
        <span
          className={`max-w-full break-words rounded-full px-2.5 py-1 text-center text-xs font-extrabold uppercase tracking-wide ${
            tone === "dark" ? "bg-white text-ink-950" : "bg-ink-950 text-white"
          }`}
        >
          Indisponível
        </span>
      )}
    </>
  );
}

/**
 * Barra fixa de contatos: só os botões que o restaurante configurou.
 * Sem link configurado, sem botão e sem barra.
 */
export function ContactBar({ settings, tone = "light" }: { settings: MenuSettings | null; tone?: MenuTone }) {
  const whatsappUrl = buildWhatsAppUrl(settings?.contacts?.whatsapp);
  const instagramUrl = buildInstagramUrl(settings?.contacts?.instagram);
  const deliveryUrl = normalizeExternalUrl(settings?.external_links?.delivery_url);
  if (!whatsappUrl && !instagramUrl && !deliveryUrl) return null;
  const dark = tone === "dark";
  return (
    <nav
      aria-label="Contatos do restaurante"
      className={`fixed inset-x-0 bottom-0 z-10 ${
        dark ? "border-t border-ink-700 bg-ink-950" : "border-t border-ink-200 bg-white"
      }`}
    >
      <div className={`${MENU_CONTAINER_CLASS} flex gap-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3`}>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full bg-brand-600 px-2 py-2.5 text-center text-sm font-bold text-white transition-colors hover:bg-brand-700 active:scale-[0.98]"
          >
            WhatsApp
          </a>
        )}
        {instagramUrl && (
          <a
            href={instagramUrl}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full px-2 py-2.5 text-center text-sm font-bold transition-transform active:scale-[0.98] ${
              dark ? "bg-white text-ink-950" : "bg-ink-950 text-white"
            }`}
          >
            Instagram
          </a>
        )}
        {deliveryUrl && (
          <a
            href={deliveryUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full bg-[var(--menu-primary-strong,#146c3e)] px-2 py-2.5 text-center text-sm font-bold text-white transition-transform active:scale-[0.98]"
          >
            Delivery
          </a>
        )}
      </div>
    </nav>
  );
}

/**
 * Rodapé do cardápio público: só o crédito discreto da plataforma.
 * A marca em destaque é a do restaurante (nome, logo e banner no
 * topo); "KataGrowth" não vira título, selo nem nome de template na
 * frente do cliente.
 */
export function MenuFooterNote({ tone = "light" }: { tone?: MenuTone }) {
  return (
    <footer
      className={`${MENU_CONTAINER_CLASS} px-4 pt-8 text-center text-xs leading-relaxed ${
        tone === "dark" ? "text-ink-200" : "text-ink-600"
      }`}
    >
      <p>{MENU_PLATFORM_CREDIT}</p>
    </footer>
  );
}
