"use client";

/**
 * FOOD MENU — peças compartilhadas dos 4 templates (Fase 6).
 * Busca, chips, contatos, rodapé, foto e selos são os mesmos em todos
 * os templates: o que muda é o layout, a hierarquia, a grade e o
 * tratamento da foto (ver minimal.tsx, premium.tsx, fastFood.tsx e
 * natural.tsx). `tone="dark"` adapta as peças ao template Premium
 * (fundo escuro); a cor do restaurante (--menu-primary) manda nos
 * destaques em todos eles. Nenhuma peça aqui cria ação de pedido
 * além do botão Pedir (FOOD ORDER).
 */
import { useEffect, useRef, useState } from "react";
import type { MenuCategoryWithProducts, MenuData, MenuProduct, MenuSettings } from "@/modules/menu/types";
import { buildInstagramUrl, buildWhatsAppUrl, normalizeExternalUrl } from "@/modules/menu/helpers";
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
      ? "border-[1.5px] border-[var(--menu-primary)] bg-transparent text-[var(--menu-primary)] hover:bg-[var(--menu-primary)] hover:text-white"
      : "bg-[var(--menu-primary)] text-white shadow-soft";
  return (
    <button
      type="button"
      onClick={() => onAddProduct(product)}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full py-2 pl-4 pr-2 text-sm font-bold transition-all active:scale-95 ${style} ${className}`}
      aria-label={`Pedir ${product.name}`}
    >
      Pedir
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full text-base leading-none ${
          variant === "outline" ? "bg-[color-mix(in_srgb,var(--menu-primary)_10%,transparent)]" : "bg-white/25"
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
        className={`pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 ${dark ? "text-white/50" : "text-ink-400"}`}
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
        className={`min-h-11 w-full rounded-full py-2.5 pl-11 pr-4 text-base outline-none transition-shadow focus:ring-2 focus:ring-[color-mix(in_srgb,var(--menu-primary)_40%,transparent)] ${
          dark
            ? "border border-white/15 bg-white/[0.07] text-white placeholder:text-white/45 focus:border-[var(--menu-primary)]"
            : "border border-ink-200 bg-white text-ink-950 placeholder:text-ink-400 focus:border-[var(--menu-primary)]"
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
      className={`sticky z-30 -mx-4 px-4 pb-2.5 pt-3 backdrop-blur ${
        dark ? "border-b border-white/10 bg-[#121110]/95" : "border-b border-ink-100/70 bg-white/95"
      }`}
      style={{ top: "var(--menu-sticky-top, 0px)" }}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <MenuSearchInput query={query} onQueryChange={onQueryChange} tone={tone} />
        </div>
        <div
          className={`flex shrink-0 overflow-hidden rounded-full border ${dark ? "border-white/15" : "border-ink-200"}`}
          role="group"
          aria-label="Visualização do cardápio"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("list")}
            aria-pressed={viewMode === "list"}
            className={`min-h-11 px-3.5 py-2.5 text-xs font-bold transition-colors ${
              viewMode === "list"
                ? "bg-[var(--menu-primary)] text-white"
                : dark
                  ? "bg-transparent text-white/70"
                  : "bg-white text-ink-700"
            }`}
          >
            Lista
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            aria-pressed={viewMode === "grid"}
            className={`min-h-11 px-3.5 py-2.5 text-xs font-bold transition-colors ${
              viewMode === "grid"
                ? "bg-[var(--menu-primary)] text-white"
                : dark
                  ? "bg-transparent text-white/70"
                  : "bg-white text-ink-700"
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
              className={`min-h-9 shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                activeId === category.id
                  ? "border-[var(--menu-primary)] bg-[var(--menu-primary)] text-white shadow-soft"
                  : dark
                    ? "border-white/15 bg-white/[0.06] text-white/75"
                    : "border-ink-200 bg-white text-ink-700"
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
      className={`rounded-[28px] border border-dashed px-6 py-10 text-center ${
        tone === "dark" ? "border-white/15 bg-white/[0.04] text-white/70" : "border-ink-200 bg-cream-100/70 text-ink-600"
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
      className={`mt-6 rounded-[28px] border border-dashed px-6 py-10 text-center ${
        tone === "dark" ? "border-white/15 bg-white/[0.04] text-white/70" : "border-ink-200 bg-cream-100/70 text-ink-600"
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
 * Foto do produto (primeira imagem aprovada) ou bloco "Sem foto".
 * Nunca imagem gerada ou falsa: sem foto aprovada, bloco neutro e
 * COMPACTO (emptyClassName) — placeholder gigante não pode ocupar a
 * tela do celular nem empurrar o cardápio.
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
      className={`${emptyClassName ?? className} flex items-center justify-center text-xs font-medium ${
        tone === "dark" ? "bg-white/[0.06] text-white/40" : "bg-ink-50 text-ink-400"
      }`}
      aria-hidden="true"
    >
      Sem foto
    </div>
  );
}

/** Selos do produto: Destaque e Indisponível (sempre texto, nunca ação). */
export function ProductBadges({ product, tone = "light" }: { product: MenuProduct; tone?: MenuTone }) {
  return (
    <>
      {product.is_featured && (
        <span className="rounded-full bg-accent-500 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-white shadow-soft">
          Destaque
        </span>
      )}
      {!product.is_available && (
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${
            tone === "dark" ? "bg-white/10 text-white/60" : "bg-ink-100 text-ink-600"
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
      className={`fixed inset-x-0 bottom-0 z-10 backdrop-blur ${
        dark ? "border-t border-white/10 bg-[#121110]/95" : "border-t border-ink-100 bg-white/95"
      }`}
    >
      <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-brand-600 px-4 py-2.5 text-center text-sm font-bold text-white shadow-glow transition-transform active:scale-[0.98]"
          >
            WhatsApp
          </a>
        )}
        {instagramUrl && (
          <a
            href={instagramUrl}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-4 py-2.5 text-center text-sm font-bold transition-transform active:scale-[0.98] ${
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
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[var(--menu-primary)] px-4 py-2.5 text-center text-sm font-bold text-white transition-transform active:scale-[0.98]"
          >
            Delivery
          </a>
        )}
      </div>
    </nav>
  );
}

export function MenuFooterNote({
  templateName,
  tone = "light",
}: {
  templateName: string | null;
  tone?: MenuTone;
}) {
  return (
    <footer
      className={`mx-auto max-w-2xl px-4 pt-12 text-center text-xs leading-relaxed ${
        tone === "dark" ? "text-white/40" : "text-ink-400"
      }`}
    >
      <p className="font-bold">Cardápio digital KataGrowth</p>
      {templateName && <p className="mt-1">Template: {templateName}</p>}
      <p className="mt-1">Peça pelo cardápio: delivery, retirada ou na sua mesa pelo QR Code.</p>
    </footer>
  );
}
