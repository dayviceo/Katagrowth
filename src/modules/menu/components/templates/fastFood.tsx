"use client";

/**
 * FOOD MENU — template Fast Food.
 * Direto e denso, mas simples: cabeçalho chapado na cor do
 * restaurante (variante com contraste), nome em caixa alta,
 * categorias em faixa escura e cartões brancos com borda leve.
 */
import { formatBRL } from "@/lib/format";
import { emptyPhotoClass, getContactAddress, todayHours } from "@/modules/menu/helpers";
import { categoryAnchorId } from "@/modules/orders/customer";
import {
  ContactBar,
  EmptyMenuNotice,
  MenuFooterNote,
  MenuToolbar,
  NoResultsNotice,
  ProductBadges,
  ProductPhoto,
  RestaurantLogo,
  MENU_CONTAINER_CLASS,
  type TemplateProps,
  AddToCartButton,
} from "@/modules/menu/components/templates/shared";

export function FastFoodMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  const hours = todayHours(settings?.opening_hours);
  return (
    <div className="min-h-screen bg-cream-50 pb-44 text-ink-950">
      <header className="bg-[var(--menu-primary-strong,#146c3e)] px-4 pb-5 pt-5 text-white sm:pb-7 sm:pt-7">
        <div className={`${MENU_CONTAINER_CLASS} flex items-center gap-4`}>
          <RestaurantLogo
            logoUrl={branding?.logo_url}
            restaurantName={data.tenant.name}
            className="h-14 w-14 shrink-0 rounded-2xl bg-white p-0.5 sm:h-16 sm:w-16"
            onPrimary
          />
          <div className="min-w-0">
            <p className="inline-block rounded-md bg-ink-950 px-2 py-1 text-xs font-extrabold uppercase tracking-[0.18em] text-white">
              Cardápio
            </p>
            <h1 className="mt-1.5 max-w-3xl break-words text-[26px] font-black uppercase leading-[1.08] tracking-tight sm:mt-2 sm:text-4xl">
              {data.tenant.name}
            </h1>
          </div>
        </div>
        <div className={MENU_CONTAINER_CLASS}>
          {address && <p className="mt-2 max-w-2xl break-words text-sm font-semibold text-white sm:mt-3 sm:text-base">{address}</p>}
          {hours && (
            <p className="mt-0.5 text-sm font-semibold text-white sm:text-base">
              Hoje: {hours.open} – {hours.close}
            </p>
          )}
        </div>
      </header>
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-24 w-full object-cover sm:h-32" />
      )}

      <main className={`${MENU_CONTAINER_CLASS} px-4 pt-4 sm:pt-5`}>
        {totalProducts === 0 ? (
          <EmptyMenuNotice />
        ) : (
          <>
            <MenuToolbar categories={categories} query={query} onQueryChange={onQueryChange} viewMode={viewMode} onViewModeChange={onViewModeChange} />
            {categories.length === 0 ? (
              <NoResultsNotice query={query} />
            ) : (
              categories.map((category) => (
                <section key={category.id} id={categoryAnchorId(category.id)} className="mt-6 scroll-mt-36 sm:mt-9" aria-label={category.name}>
                  <h2 className="inline-block max-w-full break-words rounded-xl bg-ink-950 px-3.5 py-2 text-lg font-black uppercase tracking-wide text-white">
                    {category.name}
                  </h2>
                  <div className={viewMode === "grid" ? "mt-4 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3" : "mt-4 flex flex-col gap-3 md:grid md:grid-cols-2"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`min-w-0 overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-soft ${
                          viewMode === "list" ? "flex" : ""
                        } ${product.is_available ? "" : "[&_img]:grayscale"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponível)`}
                      >
                        <div className={`relative ${viewMode === "list" ? "shrink-0" : ""}`}>
                          <ProductPhoto
                            product={product}
                            className={viewMode === "grid" ? "aspect-[4/3] w-full" : "h-full min-h-24 w-24 sm:min-h-28 sm:w-28"}
                            emptyClassName={emptyPhotoClass("fast_food", viewMode)}
                          />
                          {product.is_featured && (
                            <span className="absolute left-2 top-2 max-w-[calc(100%-1rem)] break-words rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-center text-xs font-extrabold uppercase tracking-wide text-amber-900">
                              Destaque
                            </span>
                          )}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
                          <h3 className="line-clamp-2 break-words text-base font-extrabold leading-snug">{product.name}</h3>
                          {!product.is_available && (
                            <div className="flex flex-wrap gap-1">
                              <ProductBadges product={{ ...product, is_featured: false }} />
                            </div>
                          )}
                          {product.description && (
                            <p className="line-clamp-2 text-sm leading-snug text-ink-700">{product.description}</p>
                          )}
                          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1.5">
                            <p className="text-lg font-extrabold tabular-nums tracking-tight text-[var(--menu-primary-strong,#146c3e)]">
                              {formatBRL(product.price_cents)}
                            </p>
                            <AddToCartButton
                              product={product}
                              orderingEnabled={orderingEnabled}
                              onAddProduct={onAddProduct}
                            />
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

      <MenuFooterNote />
      <ContactBar settings={settings} />
    </div>
  );
}
