"use client";

/**
 * FOOD MENU - template Premium (Fase 6).
 * Editorial: banner em destaque com o nome sobre a foto, logo
 * centralizada sobrepondo o banner, titulos de categoria centralizados
 * com divisores, foto grande no topo do cartao e espacamento generoso.
 * O produto em destaque ganha contorno na cor da marca.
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
    <div className="min-h-screen bg-cream-50 pb-32 text-ink-950">
      {branding?.banner_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-64 w-full object-cover" />
      ) : (
        <div className="h-64 w-full bg-[var(--menu-primary)]" aria-hidden="true" />
      )}

      <header className="mx-auto max-w-2xl px-4">
        {branding?.logo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.logo_url}
            alt={`Logo de ${data.tenant.name}`}
            className="-mt-10 relative mx-auto h-20 w-20 rounded-full bg-white object-cover ring-4 ring-white"
          />
        )}
        <div className="mt-3 text-center">
          <h1 className="text-3xl font-bold leading-tight text-ink-950 sm:text-4xl">{data.tenant.name}</h1>
          <p className="mt-1 text-sm text-ink-500">Cardápio digital</p>
          {address && <p className="text-sm text-ink-600">{address}</p>}
          {hours && (
            <p className="mt-1 text-sm text-ink-600">
              Hoje: {hours.open} - {hours.close}
            </p>
          )}
        </div>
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
                  <div className="flex items-center gap-3">
                    <span className="h-px flex-1 bg-ink-100" aria-hidden="true" />
                    <h2 className="text-center text-2xl font-bold tracking-tight text-[var(--menu-primary)]">{category.name}</h2>
                    <span className="h-px flex-1 bg-ink-100" aria-hidden="true" />
                  </div>
                  <div className={viewMode === "grid" ? "mt-5 grid grid-cols-2 gap-3" : "mt-5 flex flex-col gap-5"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`overflow-hidden rounded-[28px] border border-ink-100/80 bg-white shadow-soft transition-shadow hover:shadow-pop ${
                          product.is_featured ? "ring-2 ring-[var(--menu-primary)]" : ""
                        } ${product.is_available ? "" : "opacity-60"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponivel)`}
                      >
                        <ProductPhoto
                          product={product}
                          className={viewMode === "grid" ? "h-28 w-full" : "h-44 w-full"}
                          emptyClassName={viewMode === "grid" ? "h-14 w-full" : "h-20 w-full"}
                        />
                        <div className="flex flex-col gap-1 p-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-semibold leading-snug">{product.name}</h3>
                            <ProductBadges product={product} />
                          </div>
                          {product.description && <p className="text-sm leading-snug text-ink-600">{product.description}</p>}
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <p className="text-xl font-extrabold tracking-tight text-[var(--menu-primary)]">{formatBRL(product.price_cents)}</p>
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
  );
}
