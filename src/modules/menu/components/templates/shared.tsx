"use client";

/**
 * FOOD MENU - pecas compartilhadas dos 4 templates (Fase 6).
 * Busca, barra de contatos, rodape, foto do produto e selos sao iguais
 * em todos os templates: o que muda por template e o layout, a
 * hierarquia, a grade e o tratamento da foto (ver minimal.tsx,
 * premium.tsx, fastFood.tsx e natural.tsx). Nenhuma peca aqui cria
 * acao de pedido alem do botao Pedir (FOOD ORDER).
 */
import { useEffect, useRef, useState } from "react";
import type { MenuCategoryWithProducts, MenuData, MenuProduct, MenuSettings } from "@/modules/menu/types";
import { buildInstagramUrl, buildWhatsAppUrl, normalizeExternalUrl } from "@/modules/menu/helpers";
import { categoryAnchorId, type MenuViewMode } from "@/modules/orders/customer";

/** Props que todo template recebe do MenuBrowser (busca ja filtrada). */
export interface TemplateProps {
  data: MenuData;
  /** Categorias apos o filtro da busca (vazias somem). */
  categories: MenuCategoryWithProducts[];
  query: string;
  onQueryChange: (query: string) => void;
  /** Abre o modal de pedido do produto (FOOD ORDER). */
  onAddProduct: (product: MenuProduct) => void;
  /** Restaurante aceitando pedidos (config do Manager). */
  orderingEnabled: boolean;
  /** Visualizacao escolhida pelo cliente: lista ou grade. */
  viewMode: MenuViewMode;
  onViewModeChange: (mode: MenuViewMode) => void;
}

/** Botao de pedir: so para item disponivel e pedidos abertos. */
export function AddToCartButton({
  product,
  orderingEnabled,
  onAddProduct,
  className = "",
}: {
  product: MenuProduct;
  orderingEnabled: boolean;
  onAddProduct: (product: MenuProduct) => void;
  className?: string;
}) {
  if (!product.is_available || !orderingEnabled) return null;
  return (
    <button
      type="button"
      onClick={() => onAddProduct(product)}
      className={`rounded-full bg-[var(--menu-primary)] px-4 py-2 text-sm font-semibold text-white ${className}`}
      aria-label={`Pedir ${product.name}`}
    >
      Pedir
    </button>
  );
}

export function MenuSearchInput({ query, onQueryChange }: { query: string; onQueryChange: (q: string) => void }) {
  return (
    <label className="block">
      <span className="sr-only">Buscar no cardapio</span>
      <input
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Buscar no cardapio..."
        className="w-full rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-base text-neutral-900 outline-none focus:border-[var(--menu-primary)] focus:ring-2 focus:ring-[var(--menu-primary)]/30"
      />
    </label>
  );
}

/**
 * Barra fixa do cardapio (UX 2026-12-15): busca acessivel, chips de
 * categoria com rolagem horizontal (tocar rola ate a secao; a secao
 * visivel fica destacada) e alternancia lista/grade do cliente.
 * Fica sticky abaixo da faixa de mesa quando houver (--menu-sticky-top
 * definido pelo MenuBrowser). Sem rolagem infinita desorganizada:
 * o cliente sempre sabe onde esta e pula direto para a categoria.
 */
export function MenuToolbar({
  categories,
  query,
  onQueryChange,
  viewMode,
  onViewModeChange,
}: {
  categories: MenuCategoryWithProducts[];
  query: string;
  onQueryChange: (q: string) => void;
  viewMode: MenuViewMode;
  onViewModeChange: (mode: MenuViewMode) => void;
}) {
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
      className="sticky z-30 -mx-4 border-b border-neutral-200/70 bg-white/95 px-4 pb-2.5 pt-3 backdrop-blur"
      style={{ top: "var(--menu-sticky-top, 0px)" }}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <MenuSearchInput query={query} onQueryChange={onQueryChange} />
        </div>
        <div
          className="flex shrink-0 overflow-hidden rounded-full border border-neutral-300"
          role="group"
          aria-label="Visualizacao do cardapio"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("list")}
            aria-pressed={viewMode === "list"}
            className={`px-3 py-2.5 text-xs font-semibold ${viewMode === "list" ? "bg-[var(--menu-primary)] text-white" : "bg-white text-neutral-700"}`}
          >
            Lista
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            aria-pressed={viewMode === "grid"}
            className={`px-3 py-2.5 text-xs font-semibold ${viewMode === "grid" ? "bg-[var(--menu-primary)] text-white" : "bg-white text-neutral-700"}`}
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
          aria-label="Categorias do cardapio"
        >
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              data-category-chip={category.id}
              onClick={() => goToCategory(category.id)}
              aria-current={activeId === category.id ? "true" : undefined}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
                activeId === category.id
                  ? "border-[var(--menu-primary)] bg-[var(--menu-primary)] text-white"
                  : "border-neutral-300 bg-white text-neutral-700"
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

export function EmptyMenuNotice() {
  return (
    <p className="rounded-xl border border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-600">
      Este restaurante ainda nao publicou itens no cardapio. Volte em breve.
    </p>
  );
}

export function NoResultsNotice({ query }: { query: string }) {
  return (
    <p className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-600">
      Nenhum item encontrado para &ldquo;{query}&rdquo;.
    </p>
  );
}

/** Foto do produto (primeira imagem aprovada) ou bloco "Sem foto".
 * Nunca imagem gerada ou falsa: sem foto aprovada, bloco neutro e
 * COMPACTO (emptyClassName) — placeholder gigante nao pode ocupar a
 * tela do celular nem empurrar o cardapio. */
export function ProductPhoto({
  product,
  className,
  emptyClassName,
}: {
  product: MenuProduct;
  className: string;
  emptyClassName?: string;
}) {
  if (product.image_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={product.image_url} alt={product.name} loading="lazy" className={`${className} object-cover`} />;
  }
  return (
    <div
      className={`${emptyClassName ?? className} flex items-center justify-center bg-neutral-100 text-xs text-neutral-400`}
      aria-hidden="true"
    >
      Sem foto
    </div>
  );
}

/** Selos do produto: Destaque e Indisponivel (sempre texto, nunca acao). */
export function ProductBadges({ product }: { product: MenuProduct }) {
  return (
    <>
      {product.is_featured && (
        <span className="rounded-full bg-[var(--menu-primary)] px-2 py-0.5 text-[11px] font-semibold text-white">Destaque</span>
      )}
      {!product.is_available && (
        <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">Indisponivel</span>
      )}
    </>
  );
}

/** Barra fixa de contatos: so os botoes que o restaurante configurou.
 * Sem link configurado, sem botao e sem barra. */
export function ContactBar({ settings }: { settings: MenuSettings | null }) {
  const whatsappUrl = buildWhatsAppUrl(settings?.contacts?.whatsapp);
  const instagramUrl = buildInstagramUrl(settings?.contacts?.instagram);
  const deliveryUrl = normalizeExternalUrl(settings?.external_links?.delivery_url);
  if (!whatsappUrl && !instagramUrl && !deliveryUrl) return null;
  return (
    <nav aria-label="Contatos do restaurante" className="fixed inset-x-0 bottom-0 z-10 border-t border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
        {whatsappUrl && (
          <a href={whatsappUrl} target="_blank" rel="noreferrer" className="flex-1 rounded-full bg-green-600 px-4 py-2.5 text-center text-sm font-semibold text-white">
            WhatsApp
          </a>
        )}
        {instagramUrl && (
          <a href={instagramUrl} target="_blank" rel="noreferrer" className="flex-1 rounded-full bg-neutral-900 px-4 py-2.5 text-center text-sm font-semibold text-white">
            Instagram
          </a>
        )}
        {deliveryUrl && (
          <a href={deliveryUrl} target="_blank" rel="noreferrer" className="flex-1 rounded-full bg-[var(--menu-primary)] px-4 py-2.5 text-center text-sm font-semibold text-white">
            Delivery
          </a>
        )}
      </div>
    </nav>
  );
}

export function MenuFooterNote({ templateName }: { templateName: string | null }) {
  return (
    <footer className="mx-auto max-w-2xl px-4 pt-10 text-center text-xs text-neutral-400">
      <p>Cardapio digital KataGrowth</p>
      {templateName && <p className="mt-1">Template: {templateName}</p>}
      <p className="mt-1">Peca pelo cardapio: delivery, retirada ou na sua mesa pelo QR Code.</p>
    </footer>
  );
}
