"use client";

/**
 * FOOD MENU — template Natural.
 * Orgânico e suave, mas simples: fundo claro limpo, banner em
 * cartão, logo em círculo com anel na cor do restaurante e cartões
 * brancos com borda leve. Nome e preço nunca sobre a foto.
 */
import { formatBRL } from "@/lib/format";
import { emptyPhotoClass, getContactAddress } from "@/modules/menu/helpers";
import { categoryAnchorId } from "@/modules/orders/customer";
import {
  ContactBar,
  EmptyMenuNotice,
  MenuFooterNote,
  MenuInfoChips,
  MenuToolbar,
  NoResultsNotice,
  ProductBadges,
  ProductPhoto,
  RestaurantLogo,
  MENU_CONTAINER_CLASS,
  productCardOpenProps,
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

export function NaturalMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, orderInfo, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  return (
    <div className="relative min-h-screen overflow-x-clip bg-cream-50 pb-44 text-ink-950">
      <div className="relative">
        {branding?.banner_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.banner_url}
            alt=""
            aria-hidden="true"
            className="mx-4 mt-3 h-32 w-[calc(100%-2rem)] rounded-2xl object-cover sm:mt-4 sm:h-44"
          />
        )}
        {/* Cabeçalho estilo iFood: logo sobrepondo o banner em cartão,
            nome e selos de status/tempo/entrega centralizados. */}
        <header className={`kg-rise ${MENU_CONTAINER_CLASS} px-4 text-center ${branding?.banner_url ? "" : "pt-5 sm:pt-8"}`}>
          <RestaurantLogo
            logoUrl={branding?.logo_url}
            restaurantName={data.tenant.name}
            className={`mx-auto h-20 w-20 rounded-full bg-cream-50 p-1 shadow-soft ring-2 ring-[var(--menu-primary-strong,#146c3e)] sm:h-24 sm:w-24 ${branding?.banner_url ? "relative z-10 -mt-10 sm:-mt-12" : ""}`}
            imgClassName="bg-white"
            textClassName="text-4xl"
          />
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.26em] text-[var(--menu-primary-strong,#146c3e)]">
            <Leaf className="h-3.5 w-3.5" />
            Cardápio
            <Leaf className="h-3.5 w-3.5 -scale-x-100" />
          </p>
          <h1 className="mx-auto mt-1.5 max-w-3xl break-words text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-[44px]">
            {data.tenant.name}
          </h1>
          {address && <p className="mx-auto mt-2 max-w-2xl break-words text-sm text-ink-700 sm:text-base">{address}</p>}
          <div className="mt-3 flex justify-center">
            <MenuInfoChips settings={settings} orderInfo={orderInfo} align="center" />
          </div>
        </header>

        <main className={`${MENU_CONTAINER_CLASS} px-4 pt-4 sm:pt-6`}>
          {totalProducts === 0 ? (
            <EmptyMenuNotice />
          ) : (
            <>
              <MenuToolbar categories={categories} query={query} onQueryChange={onQueryChange} viewMode={viewMode} onViewModeChange={onViewModeChange} />
              {categories.length === 0 ? (
                <NoResultsNotice query={query} />
              ) : (
                categories.map((category) => (
                  <section key={category.id} id={categoryAnchorId(category.id)} className="kg-rise mt-7 scroll-mt-36 sm:mt-10" aria-label={category.name}>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full rounded-br-2xl bg-[color-mix(in_srgb,var(--menu-primary)_12%,transparent)] text-[var(--menu-primary-strong,#146c3e)]" aria-hidden="true">
                        <Leaf className="h-[18px] w-[18px]" />
                      </span>
                      <h2 className="min-w-0 break-words text-[22px] font-extrabold tracking-tight sm:text-[24px]">{category.name}</h2>
                      <span className="h-px flex-1 bg-ink-200" aria-hidden="true" />
                    </div>
                    <div className={viewMode === "grid" ? "mt-4 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:mt-5 sm:gap-4" : "mt-4 flex flex-col gap-4 sm:mt-5 sm:gap-5 md:grid md:grid-cols-2"}>
                      {category.products.map((product) => {
                        const openProps = productCardOpenProps(product, orderingEnabled, onAddProduct);
                        return (
                        <article
                          key={product.id}
                          onClick={openProps.onClick}
                          className={`min-w-0 overflow-hidden rounded-[1.125rem] border border-ink-200 bg-white p-3 shadow-[0_1px_2px_rgba(23,33,28,0.06),0_14px_30px_-22px_rgba(23,33,28,0.4)] transition hover:-translate-y-0.5 hover:shadow-[0_2px_4px_rgba(23,33,28,0.07),0_20px_38px_-22px_rgba(23,33,28,0.45)] ${openProps.className} ${
                            product.is_available ? "" : "[&_img]:grayscale"
                          }`}
                          aria-label={product.is_available ? product.name : `${product.name} (indisponível)`}
                        >
                          <ProductPhoto
                            product={product}
                            className={viewMode === "grid" ? "aspect-[4/3] w-full rounded-xl" : "h-36 w-full rounded-xl sm:h-44"}
                            emptyClassName={emptyPhotoClass("natural", viewMode)}
                          />
                          <div className="flex flex-col gap-1 px-1.5 pb-1.5 pt-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="min-w-0 break-words text-[17px] font-bold leading-snug tracking-tight">{product.name}</h3>
                              <ProductBadges product={product} />
                            </div>
                            {product.description && (
                              <p className="line-clamp-3 break-words text-sm leading-relaxed text-ink-600">{product.description}</p>
                            )}
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <p className="text-lg font-extrabold tabular-nums tracking-tight text-[var(--menu-primary-strong,#146c3e)]">
                                {formatBRL(product.price_cents)}
                              </p>
                              <AddToCartButton product={product} orderingEnabled={orderingEnabled} onAddProduct={onAddProduct} />
                            </div>
                          </div>
                        </article>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </>
          )}
        </main>

        <MenuFooterNote />
        <ContactBar settings={settings} />
      </div>
    </div>
  );
}
