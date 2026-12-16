"use client";

/**
 * FOOD MENU - template Natural (Fase 6).
 * Organico e suave: fundo claro, banner em cartao arredondado, logo
 * centralizada com contorno, cartoes bem arredondados com sombra
 * suave e foto grande arredondada no topo do cartao.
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

export function NaturalMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  const hours = todayHours(settings?.opening_hours);
  return (
    <div className="min-h-screen bg-stone-50 pb-28 text-stone-900">
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="mx-4 mt-4 h-40 w-[calc(100%-2rem)] rounded-3xl object-cover" />
      )}
      <header className="mx-auto max-w-2xl px-4 pt-6 text-center">
        {branding?.logo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.logo_url}
            alt={`Logo de ${data.tenant.name}`}
            className="mx-auto h-20 w-20 rounded-full object-cover ring-2 ring-[var(--menu-secondary)]"
          />
        )}
        <h1 className="mt-3 text-2xl font-bold leading-tight sm:text-3xl">{data.tenant.name}</h1>
        <p className="mt-1 text-sm text-stone-500">Cardapio digital</p>
        {address && <p className="mt-3 text-sm text-stone-600">{address}</p>}
        {hours && (
          <p className="mt-1 text-sm text-stone-600">
            Hoje: {hours.open} - {hours.close}
          </p>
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
                <section key={category.id} id={categoryAnchorId(category.id)} className="mt-8 scroll-mt-36" aria-label={category.name}>
                  <h2 className="text-xl font-bold tracking-tight text-[var(--menu-primary)]">{category.name}</h2>
                  <div className="mt-1 h-px bg-stone-200" aria-hidden="true" />
                  <div className={viewMode === "grid" ? "mt-4 grid grid-cols-2 gap-3" : "mt-4 flex flex-col gap-4"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`overflow-hidden rounded-3xl bg-white p-3 shadow-sm ${product.is_available ? "" : "opacity-60"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponivel)`}
                      >
                        <ProductPhoto
                          product={product}
                          className={viewMode === "grid" ? "h-24 w-full rounded-2xl" : "h-36 w-full rounded-2xl"}
                          emptyClassName={viewMode === "grid" ? "h-14 w-full rounded-2xl" : "h-20 w-full rounded-2xl"}
                        />
                        <div className="flex flex-col gap-1 px-1 pb-1 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold leading-snug">{product.name}</h3>
                            <ProductBadges product={product} />
                          </div>
                          {product.description && <p className="text-sm leading-snug text-stone-600">{product.description}</p>}
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <p className="text-base font-bold text-[var(--menu-primary)]">{formatBRL(product.price_cents)}</p>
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
