"use client";

/**
 * FOOD MENU — template Premium.
 * Escuro e simples: fundo ink-950 sólido, texto branco/ink-100 com
 * contraste AA, categorias centralizadas entre divisores finos e
 * foto grande. A cor do restaurante aparece na variante clareada
 * (--menu-primary-on-dark) em preço e destaques. O nome do
 * restaurante fica ABAIXO do banner, sobre fundo sólido — nunca
 * texto direto sobre a foto.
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

export function PremiumMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, orderInfo, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  return (
    <div className="min-h-screen bg-ink-950 pb-44 text-white">
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-36 w-full object-cover sm:h-64" />
      )}
      {/* Cabeçalho estilo iFood: logo sobrepondo o banner, nome e
          selos de status/tempo/entrega à esquerda, sobre fundo sólido
          (nunca texto direto sobre a foto). */}
      <header className={`kg-rise ${MENU_CONTAINER_CLASS} px-4 ${branding?.banner_url ? "" : "pt-5 sm:pt-8"}`}>
        <RestaurantLogo
          logoUrl={branding?.logo_url}
          restaurantName={data.tenant.name}
          className={`h-20 w-20 rounded-3xl ring-4 ring-ink-950 sm:h-24 sm:w-24 ${branding?.banner_url ? "relative z-10 -mt-10 sm:-mt-12" : ""}`}
          imgClassName="bg-ink-900"
          textClassName="text-4xl"
        />
        <p className="mt-3 text-xs font-extrabold uppercase tracking-[0.3em] text-[var(--menu-primary-on-dark,#ffffff)]">
          Cardápio
        </p>
        <h1 className="mt-1.5 max-w-3xl break-words text-3xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl">
          {data.tenant.name}
        </h1>
        {address && <p className="mt-2 max-w-2xl break-words text-sm text-ink-100 sm:text-base">{address}</p>}
        <div className="mt-3">
          <MenuInfoChips settings={settings} orderInfo={orderInfo} tone="dark" />
        </div>
      </header>

      <main className={`${MENU_CONTAINER_CLASS} px-4 pt-4 sm:pt-6`}>
        {totalProducts === 0 ? (
          <EmptyMenuNotice tone="dark" />
        ) : (
          <>
            <MenuToolbar categories={categories} query={query} onQueryChange={onQueryChange} viewMode={viewMode} onViewModeChange={onViewModeChange} tone="dark" />
            {categories.length === 0 ? (
              <NoResultsNotice query={query} tone="dark" />
            ) : (
              categories.map((category) => (
                <section key={category.id} id={categoryAnchorId(category.id)} className="kg-rise mt-8 scroll-mt-36 sm:mt-12" aria-label={category.name}>
                  <div className="flex items-center gap-4">
                    <span className="h-px flex-1 bg-ink-700" aria-hidden="true" />
                    <h2 className="min-w-0 break-words text-center text-base font-extrabold uppercase tracking-[0.18em] text-white">
                      {category.name}
                    </h2>
                    <span className="h-px flex-1 bg-ink-700" aria-hidden="true" />
                  </div>
                  <div className={viewMode === "grid" ? "mt-5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:mt-7 sm:gap-4" : "mt-5 flex flex-col gap-4 sm:mt-7 sm:gap-6 md:grid md:grid-cols-2"}>
                    {category.products.map((product) => {
                      const openProps = productCardOpenProps(product, orderingEnabled, onAddProduct);
                      return (
                      <article
                        key={product.id}
                        onClick={openProps.onClick}
                        className={`min-w-0 overflow-hidden rounded-[1.125rem] border bg-[linear-gradient(165deg,#1d2620,#141a16)] shadow-[0_16px_36px_-24px_rgba(0,0,0,0.9)] transition hover:border-ink-500 ${openProps.className} ${
                          product.is_featured
                            ? "border-2 border-[var(--menu-primary-on-dark,#ffffff)]"
                            : "border-ink-700"
                        } ${product.is_available ? "" : "[&_img]:grayscale"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponível)`}
                      >
                        <ProductPhoto
                          product={product}
                          tone="dark"
                          className={viewMode === "grid" ? "aspect-[4/3] w-full" : "h-40 w-full sm:h-52"}
                          emptyClassName={emptyPhotoClass("premium", viewMode)}
                        />
                        <div className="flex flex-col gap-1.5 p-4 sm:p-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="min-w-0 break-words text-lg font-bold leading-snug tracking-tight text-white">{product.name}</h3>
                            <ProductBadges product={product} tone="dark" />
                          </div>
                          {product.description && (
                            <p className="line-clamp-3 break-words text-sm leading-relaxed text-ink-100">{product.description}</p>
                          )}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink-700 pt-3.5">
                            <p className="text-xl font-extrabold tabular-nums tracking-tight text-[var(--menu-primary-on-dark,#ffffff)]">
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

      <MenuFooterNote tone="dark" />
      <ContactBar settings={settings} tone="dark" />
    </div>
  );
}
