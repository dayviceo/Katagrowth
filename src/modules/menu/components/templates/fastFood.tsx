"use client";

/**
 * FOOD MENU - template Fast Food (Fase 6).
 * Direto e forte: cabecalho na cor da marca com o nome em caixa alta,
 * titulos de categoria em caixa alta, grade de 2 colunas com foto
 * quadrada no topo do cartao e preco como selo na cor da marca.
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

export function FastFoodMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  const hours = todayHours(settings?.opening_hours);
  return (
    <div className="min-h-screen bg-cream-50 pb-32 text-ink-950">
      <header className="bg-[var(--menu-primary)] px-4 pb-8 pt-7 text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-4">
          {branding?.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logo_url} alt={`Logo de ${data.tenant.name}`} className="h-14 w-14 shrink-0 rounded-lg bg-white object-cover p-0.5" />
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold uppercase leading-tight tracking-wide">{data.tenant.name}</h1>
            <p className="mt-0.5 text-sm text-white/85">Cardápio digital</p>
          </div>
        </div>
        <div className="mx-auto max-w-2xl">
          {address && <p className="mt-3 text-sm text-white/85">{address}</p>}
          {hours && (
            <p className="mt-0.5 text-sm text-white/85">
              Hoje: {hours.open} - {hours.close}
            </p>
          )}
        </div>
      </header>
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-28 w-full object-cover" />
      )}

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
                  <h2 className="text-xl font-extrabold uppercase tracking-wide text-[var(--menu-primary)]">{category.name}</h2>
                  <div className={viewMode === "grid" ? "mt-3 grid grid-cols-2 gap-3" : "mt-3 flex flex-col gap-3"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`overflow-hidden rounded-3xl border-2 border-ink-950 bg-white shadow-soft ${viewMode === "list" ? "flex" : ""} ${product.is_available ? "" : "opacity-60"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponivel)`}
                      >
                        <ProductPhoto
                          product={product}
                          className={viewMode === "grid" ? "aspect-square w-full" : "h-24 w-24 shrink-0"}
                          emptyClassName={viewMode === "grid" ? "h-14 w-full" : "h-24 w-20 shrink-0"}
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-1 p-2">
                          <h3 className="line-clamp-2 text-sm font-bold leading-snug">{product.name}</h3>
                          <div className="flex flex-wrap gap-1">
                            <ProductBadges product={product} />
                          </div>
                          {product.description && (
                            <p className="line-clamp-2 text-xs leading-snug text-ink-600">{product.description}</p>
                          )}
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <p className="inline-block rounded-full bg-[var(--menu-primary)] px-2 py-0.5 text-sm font-extrabold text-white">
                              {formatBRL(product.price_cents)}
                            </p>
                            <AddToCartButton product={product} orderingEnabled={orderingEnabled} onAddProduct={onAddProduct} className="px-3 py-1.5 text-xs" />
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
