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
    <div className="min-h-screen bg-ink-950 pb-44 text-white">
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-56 w-full object-cover sm:h-64" />
      )}
      <header className="mx-auto max-w-2xl px-4 pt-8 text-center">
        {branding?.logo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.logo_url}
            alt={`Logo de ${data.tenant.name}`}
            className="mx-auto h-24 w-24 rounded-full bg-ink-900 object-cover ring-2 ring-white"
          />
        )}
        <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.3em] text-[var(--menu-primary-on-dark,#ffffff)]">
          Cardápio
        </p>
        <h1 className="mt-2 break-words text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl">
          {data.tenant.name}
        </h1>
        {address && <p className="mt-4 text-base text-ink-100">{address}</p>}
        {hours && (
          <p className="mt-1 text-base text-ink-100">
            Hoje: <strong className="font-semibold text-white">{hours.open} – {hours.close}</strong>
          </p>
        )}
      </header>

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
                    <span className="h-px flex-1 bg-ink-700" aria-hidden="true" />
                    <h2 className="min-w-0 break-words text-center text-base font-extrabold uppercase tracking-[0.18em] text-white">
                      {category.name}
                    </h2>
                    <span className="h-px flex-1 bg-ink-700" aria-hidden="true" />
                  </div>
                  <div className={viewMode === "grid" ? "mt-7 grid grid-cols-2 gap-4" : "mt-7 flex flex-col gap-6"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`min-w-0 overflow-hidden rounded-2xl border bg-ink-900 ${
                          product.is_featured
                            ? "border-2 border-[var(--menu-primary-on-dark,#ffffff)]"
                            : "border-ink-700"
                        } ${product.is_available ? "" : "[&_img]:grayscale"}`}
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
                            <p className="text-sm leading-relaxed text-ink-100">{product.description}</p>
                          )}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink-700 pt-3.5">
                            <p className="text-xl font-extrabold tabular-nums tracking-tight text-[var(--menu-primary-on-dark,#ffffff)]">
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
