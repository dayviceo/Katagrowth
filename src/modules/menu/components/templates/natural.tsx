"use client";

/**
 * FOOD MENU — template Natural.
 * Orgânico e suave: fundo areia, banner em cartão bem arredondado,
 * logo em círculo com anel na cor secundária do restaurante, folhas
 * decorativas discretas, cartões sem borda com cantos assimétricos
 * (folha) e sombra esverdeada. Calma de comida de verdade.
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

function Leaf({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M20 4C10 4 4 10 4 20c10 0 16-6 16-16ZM6.5 17.5C8 12 12 8 17.5 6.5 16 12 12 16 6.5 17.5Z" />
    </svg>
  );
}

export function NaturalMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  const hours = todayHours(settings?.opening_hours);
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#f4f1e4] pb-32 text-ink-950">
      <Leaf className="pointer-events-none absolute -right-10 top-24 h-44 w-44 rotate-12 text-[var(--menu-primary)] opacity-[0.07]" />
      <Leaf className="pointer-events-none absolute -left-14 top-[560px] h-52 w-52 -rotate-[130deg] text-[var(--menu-primary)] opacity-[0.05]" />
      <div className="relative">
        {branding?.banner_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.banner_url}
            alt=""
            aria-hidden="true"
            className="mx-4 mt-4 h-44 w-[calc(100%-2rem)] rounded-[36px] rounded-br-[72px] object-cover shadow-soft"
          />
        )}
        <header className="mx-auto max-w-2xl px-4 pt-8 text-center">
          {branding?.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logo_url}
              alt={`Logo de ${data.tenant.name}`}
              className="mx-auto h-24 w-24 rounded-full bg-white object-cover p-1 shadow-soft ring-2 ring-[var(--menu-secondary)]"
            />
          )}
          <p className="mt-5 inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.26em] text-[var(--menu-primary)]">
            <Leaf className="h-3.5 w-3.5" />
            Cardápio
            <Leaf className="h-3.5 w-3.5 -scale-x-100" />
          </p>
          <h1 className="mt-2 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-[44px]">
            {data.tenant.name}
          </h1>
          {(address || hours) && (
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-full bg-white/70 px-5 py-2 text-sm text-ink-600 shadow-soft">
              {address && <p>{address}</p>}
              {hours && (
                <p>
                  Hoje: <strong className="font-semibold text-ink-900">{hours.open} – {hours.close}</strong>
                </p>
              )}
            </div>
          )}
        </header>

        <main className="mx-auto max-w-2xl px-4 pt-6">
          {totalProducts === 0 ? (
            <EmptyMenuNotice />
          ) : (
            <>
              <MenuToolbar categories={categories} query={query} onQueryChange={onQueryChange} viewMode={viewMode} onViewModeChange={onViewModeChange} />
              {categories.length === 0 ? (
                <NoResultsNotice query={query} />
              ) : (
                categories.map((category) => (
                  <section key={category.id} id={categoryAnchorId(category.id)} className="mt-10 scroll-mt-36" aria-label={category.name}>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full rounded-br-2xl bg-[color-mix(in_srgb,var(--menu-primary)_12%,transparent)] text-[var(--menu-primary)]" aria-hidden="true">
                        <Leaf className="h-[18px] w-[18px]" />
                      </span>
                      <h2 className="text-[24px] font-extrabold tracking-tight">{category.name}</h2>
                      <span className="h-px flex-1 bg-[color-mix(in_srgb,var(--menu-primary)_20%,transparent)]" aria-hidden="true" />
                    </div>
                    <div className={viewMode === "grid" ? "mt-5 grid grid-cols-2 gap-4" : "mt-5 flex flex-col gap-5"}>
                      {category.products.map((product) => (
                        <article
                          key={product.id}
                          className={`overflow-hidden rounded-[30px] rounded-br-[52px] bg-white p-3 shadow-[0_10px_30px_-14px_rgb(60_80_55_/_0.35)] transition-shadow hover:shadow-pop ${
                            product.is_available ? "" : "opacity-60"
                          }`}
                          aria-label={product.is_available ? product.name : `${product.name} (indisponível)`}
                        >
                          <ProductPhoto
                            product={product}
                            className={viewMode === "grid" ? "aspect-[4/3] w-full rounded-[22px] rounded-br-[38px]" : "h-44 w-full rounded-[22px] rounded-br-[38px]"}
                            emptyClassName={viewMode === "grid" ? "h-14 w-full rounded-[22px]" : "h-20 w-full rounded-[22px]"}
                          />
                          <div className="flex flex-col gap-1 px-1.5 pb-1.5 pt-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-[17px] font-bold leading-snug tracking-tight">{product.name}</h3>
                              <ProductBadges product={product} />
                            </div>
                            {product.description && (
                              <p className="text-sm leading-relaxed text-ink-500">{product.description}</p>
                            )}
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <p className="text-lg font-extrabold tabular-nums tracking-tight text-[var(--menu-primary)]">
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

        <MenuFooterNote templateName={branding?.template_name ?? null} />
        <ContactBar settings={settings} />
      </div>
    </div>
  );
}
