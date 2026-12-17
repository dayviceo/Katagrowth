"use client";

/**
 * FOOD MENU — template Minimal.
 * Editorial e espaçado: fundo branco puro, muito ar, regras finas,
 * categorias numeradas como capítulos, produtos sem cartão (só
 * divisores), preço em destaque tipográfico e botão Pedir em contorno
 * na cor do restaurante. O oposto do Fast Food: calma e leitura.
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

export function MinimalMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  const hours = todayHours(settings?.opening_hours);
  return (
    <div className="min-h-screen bg-white pb-44 text-ink-950">
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-28 w-full object-cover sm:h-60" />
      )}
      <header className={`${MENU_CONTAINER_CLASS} px-5 pt-6 sm:pt-10`}>
        <div className="flex items-start gap-4 sm:gap-5">
          <RestaurantLogo
            logoUrl={branding?.logo_url}
            restaurantName={data.tenant.name}
            className="h-14 w-14 shrink-0 rounded-full ring-1 ring-ink-200 sm:h-16 sm:w-16"
          />
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-[0.28em] text-[var(--menu-primary-strong,#146c3e)]">
              Cardápio
            </p>
            <h1 className="mt-1.5 max-w-3xl break-words text-3xl font-extrabold leading-[1.08] tracking-tight sm:mt-2 sm:text-5xl">
              {data.tenant.name}
            </h1>
          </div>
        </div>
        {(address || hours) && (
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-y border-ink-200 py-2.5 text-sm text-ink-700 sm:mt-6 sm:py-3">
            {address && <p>{address}</p>}
            {hours && (
              <p>
                Hoje: <strong className="font-semibold text-ink-900">{hours.open} – {hours.close}</strong>
              </p>
            )}
          </div>
        )}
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
                <section key={category.id} id={categoryAnchorId(category.id)} className="mt-8 scroll-mt-36 sm:mt-12" aria-label={category.name}>
                  <div className="flex items-baseline gap-3">
                    <span className="text-sm font-extrabold tabular-nums text-[var(--menu-primary-strong,#146c3e)]" aria-hidden="true">
                      {String(categoryIndex + 1).padStart(2, "0")}
                    </span>
                    <h2 className="min-w-0 break-words text-[24px] font-extrabold leading-tight tracking-tight sm:text-[26px]">{category.name}</h2>
                    <span className="h-px flex-1 bg-ink-100" aria-hidden="true" />
                  </div>
                  <div className={viewMode === "grid" ? "mt-6 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8" : "mt-2 flex flex-col md:grid md:grid-cols-2 md:gap-x-8 lg:gap-x-10"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`${
                          viewMode === "grid"
                            ? "flex min-w-0 flex-col gap-3"
                            : "flex gap-3 border-b border-ink-100 py-4 last:border-b-0 sm:py-5"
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
