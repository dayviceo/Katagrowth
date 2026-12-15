"use client";

/**
 * FOOD MENU - pecas compartilhadas dos 4 templates (Fase 6).
 * Busca, barra de contatos, rodape, foto do produto e selos sao iguais
 * em todos os templates: o que muda por template e o layout, a
 * hierarquia, a grade e o tratamento da foto (ver minimal.tsx,
 * premium.tsx, fastFood.tsx e natural.tsx). Nenhuma peca aqui cria
 * acao de pedido alem do botao Pedir (FOOD ORDER).
 */
import type { MenuCategoryWithProducts, MenuData, MenuProduct, MenuSettings } from "@/modules/menu/types";
import { buildInstagramUrl, buildWhatsAppUrl, normalizeExternalUrl } from "@/modules/menu/helpers";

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
 * Nunca imagem gerada ou falsa: sem foto aprovada, bloco neutro. */
export function ProductPhoto({ product, className }: { product: MenuProduct; className: string }) {
  if (product.image_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={product.image_url} alt={product.name} loading="lazy" className={`${className} object-cover`} />;
  }
  return (
    <div className={`${className} flex items-center justify-center bg-neutral-100 text-xs text-neutral-400`} aria-hidden="true">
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
