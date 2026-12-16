"use client";

/**
 * FOOD MENU — template Minimal.
 * Editorial e espaçado: fundo branco puro, muito ar, regras finas,
 * categorias numeradas como capítulos, produtos sem cartão (só
 * divisores), preço em destaque tipográfico e botão Pedir em contorno
 * na cor do restaurante. O oposto do Fast Food: calma e leitura.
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
    <div className="min-h-screen bg-white pb-32 text-ink-950">
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-44 w-full object-cover sm:h-60" />
      )}
      <header className="mx-auto max-w-2xl px-5 pt-10">
        <div className="flex items-start gap-5">
          {branding?.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logo_url} alt={`Logo de ${data.tenant.name}`} className="h-16 w-16 shrink-0 rounded-full object-cover ring-1 ring-ink-100" />
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.28em] text-[var(--menu-primary)]">
              Cardápio
            </p>
            <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
              {data.tenant.name}
            </h1>
          </div>
        </div>
        {(address || hours) && (
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-1 border-y border-ink-100 py-3 text-sm text-ink-600">
            {address && <p>{address}</p>}
            {hours && (
              <p>
                Hoje: <strong className="font-semibold text-ink-900">{hours.open} – {hours.close}</strong>
              </p>
            )}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-2xl px-5 pt-4">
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
                <section key={category.id} id={categoryAnchorId(category.id)} className="mt-12 scroll-mt-36" aria-label={category.name}>
                  <div className="flex items-baseline gap-3">
                    <span className="text-sm font-extrabold tabular-nums text-[var(--menu-primary)]" aria-hidden="true">
                      {String(categoryIndex + 1).padStart(2, "0")}
                    </span>
                    <h2 className="text-[26px] font-extrabold leading-tight tracking-tight">{category.name}</h2>
                    <span className="h-px flex-1 bg-ink-100" aria-hidden="true" />
                  </div>
                  <div className={viewMode === "grid" ? "mt-6 grid grid-cols-2 gap-x-5 gap-y-8" : "mt-2 flex flex-col"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`${
                          viewMode === "grid"
                            ? "flex flex-col gap-3"
                            : "flex gap-3 border-b border-ink-100 py-5 last:border-b-0"
                        } ${product.is_available ? "" : "opacity-60"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponível)`}
                      >
                        <ProductPhoto
                          product={product}
                          className={viewMode === "grid" ? "aspect-[4/3] w-full rounded-2xl" : "h-24 w-24 shrink-0 rounded-2xl"}
                          emptyClassName={viewMode === "grid" ? "h-14 w-full rounded-2xl" : "h-20 w-20 shrink-0 rounded-2xl"}
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[17px] font-bold leading-snug tracking-tight">{product.name}</h3>
                            <ProductBadges product={product} />
                          </div>
                          {product.description && (
                            <p className="text-sm leading-relaxed text-ink-500">{product.description}</p>
                          )}
                          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                            <p className="text-lg font-extrabold tabular-nums tracking-tight text-[var(--menu-primary)]">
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

      <MenuFooterNote templateName={branding?.template_name ?? null} />
      <ContactBar settings={settings} />
    </div>
  );
}
