"use client";

/**
 * FOOD MENU — template Fast Food.
 * Vibrante e denso: cabeçalho chapado na cor do restaurante com
 * listras diagonais, nome em caixa alta pesada, categorias em faixa
 * inclinada, grade apertada, cartões com borda grossa e sombra dura,
 * preço como selo girado. Energia de lanchonete — o oposto do Minimal.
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
    <div className="min-h-screen bg-[#fff6e5] pb-32 text-ink-950">
      <header className="relative overflow-hidden bg-[var(--menu-primary)] px-4 pb-9 pt-7 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          aria-hidden="true"
          style={{
            backgroundImage:
              "repeating-linear-gradient(-45deg, rgb(255 255 255 / .9) 0 12px, transparent 12px 30px)",
            maskImage: "linear-gradient(100deg, transparent 45%, black)",
            WebkitMaskImage: "linear-gradient(100deg, transparent 45%, black)",
          }}
        />
        <div className="relative mx-auto flex max-w-2xl items-center gap-4">
          {branding?.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logo_url} alt={`Logo de ${data.tenant.name}`} className="h-16 w-16 shrink-0 -rotate-3 rounded-2xl border-2 border-ink-950 bg-white object-cover p-0.5 shadow-[4px_4px_0_rgb(11_23_17)]" />
          )}
          <div className="min-w-0">
            <p className="inline-block -rotate-1 rounded-md bg-ink-950 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-white">
              Cardápio
            </p>
            <h1 className="mt-2 text-[32px] font-black uppercase leading-[1.02] tracking-tight drop-shadow-[2px_2px_0_rgb(11_23_17_/_0.35)] sm:text-4xl">
              {data.tenant.name}
            </h1>
          </div>
        </div>
        <div className="relative mx-auto max-w-2xl">
          {address && <p className="mt-3 text-sm font-semibold text-white/90">{address}</p>}
          {hours && (
            <p className="mt-0.5 text-sm font-semibold text-white/90">
              Hoje: {hours.open} – {hours.close}
            </p>
          )}
        </div>
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-3"
          aria-hidden="true"
          style={{
            backgroundImage:
              "repeating-linear-gradient(-45deg, #fff6e5 0 10px, transparent 10px 20px)",
          }}
        />
      </header>
      {branding?.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={branding.banner_url} alt="" aria-hidden="true" className="h-32 w-full border-b-2 border-ink-950 object-cover" />
      )}

      <main className="mx-auto max-w-2xl px-4 pt-5">
        {totalProducts === 0 ? (
          <EmptyMenuNotice />
        ) : (
          <>
            <MenuToolbar categories={categories} query={query} onQueryChange={onQueryChange} viewMode={viewMode} onViewModeChange={onViewModeChange} />
            {categories.length === 0 ? (
              <NoResultsNotice query={query} />
            ) : (
              categories.map((category) => (
                <section key={category.id} id={categoryAnchorId(category.id)} className="mt-9 scroll-mt-36" aria-label={category.name}>
                  <h2 className="inline-block -rotate-1 rounded-lg bg-ink-950 px-3.5 py-1.5 text-lg font-black uppercase tracking-wide text-white shadow-[4px_4px_0_var(--menu-primary)]">
                    {category.name}
                  </h2>
                  <div className={viewMode === "grid" ? "mt-4 grid grid-cols-2 gap-3" : "mt-4 flex flex-col gap-3"}>
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className={`overflow-hidden rounded-2xl border-2 border-ink-950 bg-white shadow-[4px_4px_0_rgb(11_23_17)] transition-transform hover:-translate-y-0.5 ${
                          viewMode === "list" ? "flex" : ""
                        } ${product.is_available ? "" : "opacity-60"}`}
                        aria-label={product.is_available ? product.name : `${product.name} (indisponível)`}
                      >
                        <div className={`relative ${viewMode === "list" ? "shrink-0" : ""}`}>
                          <ProductPhoto
                            product={product}
                            className={viewMode === "grid" ? "aspect-[4/3] w-full" : "h-full min-h-28 w-28"}
                            emptyClassName={viewMode === "grid" ? "h-14 w-full" : "h-24 w-24"}
                          />
                          {product.is_featured && (
                            <span className="absolute left-2 top-2 -rotate-6 rounded-md bg-accent-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white shadow-[2px_2px_0_rgb(11_23_17)]">
                              Destaque
                            </span>
                          )}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
                          <h3 className="line-clamp-2 text-[15px] font-extrabold leading-snug">{product.name}</h3>
                          {!product.is_available && (
                            <div className="flex flex-wrap gap-1">
                              <ProductBadges product={{ ...product, is_featured: false }} />
                            </div>
                          )}
                          {product.description && (
                            <p className="line-clamp-2 text-xs leading-snug text-ink-600">{product.description}</p>
                          )}
                          <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
                            <p className="inline-block -rotate-2 rounded-lg bg-[var(--menu-primary)] px-2.5 py-1 text-[15px] font-black tabular-nums text-white shadow-[2px_2px_0_rgb(11_23_17)]">
                              {formatBRL(product.price_cents)}
                            </p>
                            <AddToCartButton
                              product={product}
                              orderingEnabled={orderingEnabled}
                              onAddProduct={onAddProduct}
                              className="border-2 border-ink-950 px-3 py-1.5 text-xs font-black uppercase tracking-wide shadow-[3px_3px_0_rgb(11_23_17)]"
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

      <MenuFooterNote templateName={branding?.template_name ?? null} />
      <ContactBar settings={settings} />
    </div>
  );
}
