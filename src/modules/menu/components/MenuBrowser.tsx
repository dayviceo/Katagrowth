"use client";

/**
 * FOOD MENU - navegador do cardapio (Fase 5, componente cliente).
 * Busca em texto filtra o cardapio JA carregado (nome + descricao),
 * sem nenhuma requisicao nova e sem resultado inventado. Produto
 * indisponivel aparece esmaecido, sem acao de pedido. NAO ha botao de
 * pedido/carrinho aqui: o pedido online chega na Fase 9. Os unicos
 * botoes sao os contatos que o restaurante realmente configurou
 * (WhatsApp, Instagram, delivery); sem link configurado, sem botao.
 */
import { useMemo, useState, type CSSProperties } from "react";
import { formatBRL } from "@/lib/format";
import {
  buildInstagramUrl,
  buildWhatsAppUrl,
  filterMenuCategories,
  getContactAddress,
  isValidHexColor,
  normalizeExternalUrl,
  templateVariant,
  todayHours,
} from "@/modules/menu/helpers";
import type { MenuData, MenuProduct, TemplateVariant } from "@/modules/menu/types";

const VARIANT_HEADING: Record<TemplateVariant, string> = {
  minimal: "text-xl font-bold tracking-tight",
  premium: "font-serif text-2xl font-bold tracking-tight",
  fast_food: "text-xl font-extrabold uppercase tracking-wide",
  natural: "text-xl font-bold tracking-tight",
};

const VARIANT_CARD: Record<TemplateVariant, string> = {
  minimal: "rounded-xl border border-neutral-200 bg-white",
  premium: "rounded-xl border border-neutral-200 bg-white shadow-sm",
  fast_food: "rounded-lg border-2 border-neutral-900 bg-white",
  natural: "rounded-3xl border border-stone-200 bg-white",
};

const VARIANT_IMAGE: Record<TemplateVariant, string> = {
  minimal: "h-28 w-28",
  premium: "h-40 w-40",
  fast_food: "h-24 w-24",
  natural: "h-28 w-28",
};

function ProductCard({ product, variant }: { product: MenuProduct; variant: TemplateVariant }) {
  return (
    <article
      className={`${VARIANT_CARD[variant]} flex gap-3 p-3 ${product.is_available ? "" : "opacity-60"}`}
      aria-label={product.is_available ? product.name : `${product.name} (indisponivel)`}
    >
      {product.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={product.image_url}
          alt={product.name}
          loading="lazy"
          className={`${VARIANT_IMAGE[variant]} shrink-0 rounded-lg object-cover`}
        />
      ) : (
        <div
          className={`${VARIANT_IMAGE[variant]} flex shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-xs text-neutral-400`}
          aria-hidden="true"
        >
          Sem foto
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold leading-snug">{product.name}</h3>
          {product.is_featured && (
            <span className="rounded-full bg-[var(--menu-primary)] px-2 py-0.5 text-[11px] font-semibold text-white">
              Destaque
            </span>
          )}
          {!product.is_available && (
            <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
              Indisponivel
            </span>
          )}
        </div>
        {product.description && <p className="text-sm leading-snug text-neutral-600">{product.description}</p>}
        <p className="mt-auto pt-1 text-base font-bold text-[var(--menu-primary)]">{formatBRL(product.price_cents)}</p>
      </div>
    </article>
  );
}

export function MenuBrowser({ data }: { data: MenuData }) {
  const [query, setQuery] = useState("");
  const branding = data.branding;
  const settings = data.settings;
  const variant = templateVariant(branding?.template_slug);
  const primary = isValidHexColor(branding?.primary_color) ? branding.primary_color : "#292524";
  const secondary = isValidHexColor(branding?.secondary_color) ? branding.secondary_color : "#a8a29e";
  const style = { "--menu-primary": primary, "--menu-secondary": secondary } as CSSProperties;

  const whatsappUrl = buildWhatsAppUrl(settings?.contacts?.whatsapp);
  const instagramUrl = buildInstagramUrl(settings?.contacts?.instagram);
  const deliveryUrl = normalizeExternalUrl(settings?.external_links?.delivery_url);
  const address = getContactAddress(settings?.contacts);
  const hours = todayHours(settings?.opening_hours);
  const hasContacts = Boolean(whatsappUrl || instagramUrl || deliveryUrl);

  const filtered = useMemo(() => filterMenuCategories(data.categories, query), [data.categories, query]);
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);

  return (
    <div style={style} className="min-h-screen bg-white pb-28 text-neutral-900">
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-40 w-full object-cover sm:h-56" />
      )}
      <header className="mx-auto max-w-2xl px-4 pt-6">
        <div className="flex items-start gap-4">
          {branding?.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logo_url} alt={`Logo de ${data.tenant.name}`} className="h-16 w-16 shrink-0 rounded-full object-cover" />
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{data.tenant.name}</h1>
            <p className="mt-1 text-sm text-neutral-500">Cardapio digital</p>
          </div>
        </div>
        {address && <p className="mt-3 text-sm text-neutral-600">{address}</p>}
        {hours && (
          <p className="mt-1 text-sm text-neutral-600">
            Hoje: {hours.open} - {hours.close}
          </p>
        )}
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-6">
        {totalProducts === 0 ? (
          <p className="rounded-xl border border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-600">
            Este restaurante ainda nao publicou itens no cardapio. Volte em breve.
          </p>
        ) : (
          <>
            <label className="block">
              <span className="sr-only">Buscar no cardapio</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar no cardapio..."
                className="w-full rounded-full border border-neutral-300 px-4 py-2.5 text-base outline-none focus:border-[var(--menu-primary)] focus:ring-2 focus:ring-[var(--menu-primary)]/30"
              />
            </label>

            {filtered.length === 0 ? (
              <p className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-6 text-center text-sm text-neutral-600">
                Nenhum item encontrado para &ldquo;{query}&rdquo;.
              </p>
            ) : (
              filtered.map((category) => (
                <section key={category.id} className="mt-8" aria-label={category.name}>
                  <h2 className={`${VARIANT_HEADING[variant]} text-[var(--menu-primary)]`}>{category.name}</h2>
                  <div className={`mt-3 flex flex-col ${variant === "premium" ? "gap-4" : "gap-3"}`}>
                    {category.products.map((product) => (
                      <ProductCard key={product.id} product={product} variant={variant} />
                    ))}
                  </div>
                </section>
              ))
            )}
          </>
        )}
      </main>

      <footer className="mx-auto max-w-2xl px-4 pt-10 text-center text-xs text-neutral-400">
        <p>Cardapio digital DAYVI FOOD</p>
        {branding?.template_name && <p className="mt-1">Template: {branding.template_name}</p>}
        <p className="mt-1">Pedido online em breve (Fase 9) - por enquanto, fale com o restaurante pelos contatos abaixo.</p>
      </footer>

      {hasContacts && (
        <nav
          aria-label="Contatos do restaurante"
          className="fixed inset-x-0 bottom-0 z-10 border-t border-neutral-200 bg-white/95 backdrop-blur"
        >
          <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3">
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-full bg-green-600 px-4 py-2.5 text-center text-sm font-semibold text-white"
              >
                WhatsApp
              </a>
            )}
            {instagramUrl && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-full bg-neutral-900 px-4 py-2.5 text-center text-sm font-semibold text-white"
              >
                Instagram
              </a>
            )}
            {deliveryUrl && (
              <a
                href={deliveryUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-full bg-[var(--menu-primary)] px-4 py-2.5 text-center text-sm font-semibold text-white"
              >
                Delivery
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
