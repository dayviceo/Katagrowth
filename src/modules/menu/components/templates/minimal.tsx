"use client";

/**
 * FOOD MENU — template Minimal.
 * Editorial e espaçado: fundo branco puro, muito ar, regras finas,
 * categorias numeradas como capítulos, produtos sem cartão (só
 * divisores), preço em destaque tipográfico e botão Pedir em contorno
 * na cor do restaurante. O oposto do Fast Food: calma e leitura.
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

export function MinimalMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, orderInfo, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  return (
    <div className="min-h-screen bg-white pb-44 text-ink-950">
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-32 w-full object-cover sm:h-60" />
      )}
      {/* Cabeçalho estilo iFood em leitura editorial: logo sobrepondo
          o banner, nome grande e selos de status/tempo/entrega. */}
      <header className={`kg-rise ${MENU_CONTAINER_CLASS} px-5 ${branding?.banner_url ? "" : "pt-6 sm:pt-10"}`}>
        <RestaurantLogo
          logoUrl={branding?.logo_url}
          restaurantName={data.tenant.name}
          className={`h-[72px] w-[72px] rounded-3xl ring-4 ring-white sm:h-20 sm:w-20 ${branding?.banner_url ? "relative z-10 -mt-9 sm:-mt-10" : ""}`}
        />
        <p className="mt-3 text-xs font-extrabold uppercase tracking-[0.28em] text-[var(--menu-primary-strong,#146c3e)]">
          Cardápio
        </p>
        <h1 className="mt-1.5 max-w-3xl break-words text-3xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
          {data.tenant.name}
        </h1>
        {address && <p className="mt-2 max-w-2xl break-words text-sm text-ink-700 sm:text-base">{address}</p>}
        <div className="mt-3 border-b border-ink-200 pb-4">
          <MenuInfoChips settings={settings} orderInfo={orderInfo} />
        </div>
      </header>

      <main className={`${MENU_CONTAINER_CLASS} px-5 pt-4`}>
        {totalProducts === 0 ? (
          <div className="pt-6">
            <EmptyMenuNotice />
          </div>
        ) : (
          <>
            <MenuToolbar categories={categories} query={query} onQueryChange={onQueryChange} viewMode={viewMode} onViewModeChange={onViewModeChange} />
            {categories.length === 0 ? (
              <NoResultsNotice query={query} />
            ) : (
              categories.map((category, categoryIndex) => (
                <section key={category.id} id={categoryAnchorId(category.id)} className="kg-rise mt-8 scroll-mt-36 sm:mt-12" aria-label={category.name}>
                  <div className="flex items-baseline gap-3">
                    <span className="text-sm font-extrabold tabular-nums text-[var(--menu-primary-strong,#146c3e)]" aria-hidden="true">
                      {String(categoryIndex + 1).padStart(2, "0")}
                    </span>
                    <h2 className="min-w-0 break-words text-[24px] font-extrabold leading-tight tracking-tight sm:text-[26px]">{category.name}</h2>
                    <span className="h-px flex-1 bg-ink-100" aria-hidden="true" />
                  </div>
                  <div className={viewMode === "grid" ? "mt-6 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8" : "mt-2 flex flex-col md:grid md:grid-cols-2 md:gap-x-8 lg:gap-x-10"}>
                    {category.products.map((product) => {
                      const openProps = productCardOpenProps(product, orderingEnabled, onAddProduct);
                      return (
                      <article
                        key={product.id}
                        onClick={openProps.onClick}
                        className={`${openProps.className} ${
                          viewMode === "grid"
                            ? "flex min-w-0 flex-col gap-3 rounded-[1.125rem] p-2 transition hover:bg-ink-50"
                            : "-mx-2 flex gap-3 rounded-[1.125rem] border-b border-ink-100 px-2 py-4 transition last:border-b-0 hover:bg-ink-50 sm:py-5"
                        } ${product.is_available ? "" : "[&_img]:grayscale"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponível)`}
                      >
                        <ProductPhoto
                          product={product}
                          className={viewMode === "grid" ? "aspect-[4/3] w-full rounded-2xl" : "h-20 w-20 shrink-0 rounded-2xl sm:h-24 sm:w-24"}
                          emptyClassName={emptyPhotoClass("minimal", viewMode)}
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="min-w-0 break-words text-[17px] font-bold leading-snug tracking-tight">{product.name}</h3>
                            <ProductBadges product={product} />
                          </div>
                          {product.description && (
                            <p className="line-clamp-3 break-words text-sm leading-relaxed text-ink-600">{product.description}</p>
                          )}
                          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                            <p className="text-lg font-extrabold tabular-nums tracking-tight text-[var(--menu-primary-strong,#146c3e)]">
                              {formatBRL(product.price_cents)}
                            </p>
                            <AddToCartButton product={product} orderingEnabled={orderingEnabled} onAddProduct={onAddProduct} variant="outline" />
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
  );
}
