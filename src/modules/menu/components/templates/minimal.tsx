"use client";

/**
 * FOOD MENU - template Minimal (Fase 6).
 * Lista limpa de uma coluna: cabecalho compacto com logo a esquerda,
 * foto pequena quadrada a esquerda do produto, preco abaixo da
 * descricao. Foco no texto e no preco, sem distracao.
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

export function MinimalMenu({ data, categories, query, onQueryChange, onAddProduct, orderingEnabled, viewMode, onViewModeChange }: TemplateProps) {
  const branding = data.branding;
  const settings = data.settings;
  const totalProducts = data.categories.reduce((n, c) => n + c.products.length, 0);
  const address = getContactAddress(settings?.contacts);
  const hours = todayHours(settings?.opening_hours);
  return (
    <div className="min-h-screen bg-white pb-28 text-neutral-900">
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-32 w-full object-cover sm:h-40" />
      )}
      <header className="mx-auto max-w-2xl px-4 pt-6">
        <div className="flex items-start gap-4">
          {branding?.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logo_url} alt={`Logo de ${data.tenant.name}`} className="h-14 w-14 shrink-0 rounded-full object-cover" />
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{data.tenant.name}</h1>
            <p className="mt-1 text-sm text-neutral-500">Cardapio digital</p>
          </div>
        </div>
        {address && <p className="mt-3 text-sm text-neutral-600">{address}</p>}
        {hours && (
          <p className="mt-1 text-sm text-neutral-600">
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
                  <div className={viewMode === "grid" ? "mt-3 grid grid-cols-2 gap-3" : "mt-3 flex flex-col gap-3"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`${viewMode === "grid" ? "flex flex-col gap-2" : "flex gap-3"} rounded-xl border border-neutral-200 bg-white p-3 ${product.is_available ? "" : "opacity-60"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponivel)`}
                      >
                        <ProductPhoto
                          product={product}
                          className={viewMode === "grid" ? "h-24 w-full rounded-lg" : "h-20 w-20 shrink-0 rounded-lg"}
                          emptyClassName={viewMode === "grid" ? "h-14 w-full rounded-lg" : "h-20 w-20 shrink-0 rounded-lg"}
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold leading-snug">{product.name}</h3>
                            <ProductBadges product={product} />
                          </div>
                          {product.description && <p className="text-sm leading-snug text-neutral-600">{product.description}</p>}
                          <div className="mt-auto flex items-center justify-between gap-2 pt-1">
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
