"use client";

/**
 * FOOD MENU — template Premium.
 * Escuro e sofisticado: fundo quase-preto quente, texto creme,
 * filetes dourados, categorias centralizadas entre divisores, foto
 * grande e espaçamento generoso. A cor do restaurante
 * (--menu-primary) manda em preço, botão e destaques; o dourado é só
 * filete/ornamento. Sem banner, o topo é um degradê escuro na cor do
 * restaurante (nunca foto falsa).
 */
import { formatBRL } from "@/lib/format";
import { getContactAddress, todayHours } from "@/modules/menu/helpers";
import { categoryAnchorId } from "@/modules/orders/customer";
import {
  ContactBar,
  EmptyMenuNotice,
  MenuFooterNote,
  MenuToolbar,
  NoResultsNotice,
  ProductBadges,
  ProductPhoto,
  type TemplateProps,
  AddToCartButton,
} from "@/modules/menu/components/templates/shared";

export function PremiumMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  const hours = todayHours(settings?.opening_hours);
  return (
    <div className="min-h-screen bg-[#121110] pb-32 text-[#f5efe4]">
      <div className="relative">
        {branding?.banner_url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={branding.banner_url} alt="" aria-hidden="true" className="h-72 w-full object-cover" />
            <div
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
              style={{
                background:
                  "linear-gradient(180deg, rgb(18 17 16 / .25), rgb(18 17 16 / .55) 60%, #121110)",
              }}
            />
          </>
        ) : (
          <div
            className="h-72 w-full"
            aria-hidden="true"
            style={{
              background:
                "radial-gradient(560px 300px at 50% -20%, var(--menu-primary), transparent 70%), linear-gradient(180deg, #1d1a16, #121110)",
              opacity: 0.92,
            }}
          />
        )}
        <header className="relative mx-auto -mt-36 max-w-2xl px-4 pb-2 text-center">
          {branding?.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logo_url}
              alt={`Logo de ${data.tenant.name}`}
              className="mx-auto h-24 w-24 rounded-full bg-[#1d1a16] object-cover shadow-pop ring-2 ring-accent-500/70"
            />
          )}
          <p className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.34em] text-accent-400">
            Cardápio
          </p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl">
            {data.tenant.name}
          </h1>
          <div className="mx-auto mt-5 flex max-w-[220px] items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent to-accent-500/80" />
            <span className="h-1.5 w-1.5 rotate-45 bg-accent-400" />
            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-accent-500/80" />
          </div>
          {address && <p className="mt-4 text-sm text-white/65">{address}</p>}
          {hours && (
            <p className="mt-1 text-sm text-white/65">
              Hoje: <strong className="font-semibold text-white/90">{hours.open} – {hours.close}</strong>
            </p>
          )}
        </header>
      </div>

      <main className="mx-auto max-w-2xl px-4 pt-6">
        {totalProducts === 0 ? (
          <EmptyMenuNotice tone="dark" />
        ) : (
          <>
            <MenuToolbar categories={categories} query={query} onQueryChange={onQueryChange} viewMode={viewMode} onViewModeChange={onViewModeChange} tone="dark" />
            {categories.length === 0 ? (
              <NoResultsNotice query={query} tone="dark" />
            ) : (
              categories.map((category) => (
                <section key={category.id} id={categoryAnchorId(category.id)} className="mt-12 scroll-mt-36" aria-label={category.name}>
                  <div className="flex items-center gap-4">
                    <span className="h-px flex-1 bg-gradient-to-r from-transparent to-accent-500/60" aria-hidden="true" />
                    <h2 className="text-center text-[13px] font-extrabold uppercase tracking-[0.3em] text-accent-400">
                      {category.name}
                    </h2>
                    <span className="h-px flex-1 bg-gradient-to-l from-transparent to-accent-500/60" aria-hidden="true" />
                  </div>
                  <div className={viewMode === "grid" ? "mt-7 grid grid-cols-2 gap-4" : "mt-7 flex flex-col gap-6"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`overflow-hidden rounded-[26px] border bg-white/[0.04] transition-colors ${
                          product.is_featured
                            ? "border-accent-500/60 shadow-[0_0_0_1px_rgb(245_158_11_/_0.35),0_18px_40px_-18px_rgb(0_0_0_/_0.8)]"
                            : "border-white/10"
                        } ${product.is_available ? "" : "opacity-60"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponível)`}
                      >
                        <ProductPhoto
                          product={product}
                          tone="dark"
                          className={viewMode === "grid" ? "aspect-[4/3] w-full" : "h-52 w-full"}
                          emptyClassName={viewMode === "grid" ? "h-14 w-full" : "h-20 w-full"}
                        />
                        <div className="flex flex-col gap-1.5 p-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold leading-snug tracking-tight text-white">{product.name}</h3>
                            <ProductBadges product={product} tone="dark" />
                          </div>
                          {product.description && (
                            <p className="text-sm leading-relaxed text-white/60">{product.description}</p>
                          )}
                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-3.5">
                            <p className="text-xl font-extrabold tabular-nums tracking-tight text-[color-mix(in_srgb,var(--menu-primary)_55%,#ffffff)]">
                              {formatBRL(product.price_cents)}
                            </p>
                            <AddToCartButton product={product} orderingEnabled={orderingEnabled} onAddProduct={onAddProduct} />
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))
            )}
          </>
        )}
      </main>

      <MenuFooterNote templateName={branding?.template_name ?? null} tone="dark" />
      <ContactBar settings={settings} tone="dark" />
    </div>
  );
}
