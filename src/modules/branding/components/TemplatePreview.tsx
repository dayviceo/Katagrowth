/**
 * branding - prévia real de template na Identidade (Sprint 3, Parte B).
 * Miniatura fiel do cardápio público de cada template (estrutura,
 * tipografia e cor espelham src/modules/menu/components/templates/*),
 * montada só com dados reais do restaurante: nome, logo, banner, cor
 * primária (com contraste calculado, menuColorVars) e um produto dele
 * — foto real aprovada quando existe, "Sem foto" compacto quando não.
 * Nunca barra genérica, foto gerada ou produto fictício. É decorativa
 * para leitor de tela (aria-hidden): quem seleciona lê nome e
 * descrição do template fora da miniatura; o "Pedir" aqui é span, não
 * botão morto dentro do label do radio. No celular a miniatura é
 * compacta (banner, logo, nome e foto menores, descrição do produto
 * oculta); a partir de sm volta ao tamanho maior do desktop.
 */
import type { CSSProperties } from "react";
import { formatBRL } from "@/lib/format";
import { isValidHexColor, menuColorVars, typographyFontStack } from "@/modules/menu/helpers";
import { templatePreviewSpec, type TemplatePreviewProduct } from "@/modules/branding/preview";

export interface TemplatePreviewProps {
  /** Slug do template (minimal/premium/fast_food/natural). */
  slug: string;
  restaurantName: string;
  logoUrl: string;
  bannerUrl: string;
  primaryColor: string;
  typography: string;
  product: TemplatePreviewProduct | null;
}

function LogoMark({
  logoUrl,
  restaurantName,
  className,
  imgClassName = "",
  fallbackClassName,
}: {
  logoUrl: string;
  restaurantName: string;
  className: string;
  imgClassName?: string;
  fallbackClassName: string;
}) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt="" className={`${className} ${imgClassName} object-cover`} />;
  }
  return (
    <span className={`${className} ${fallbackClassName} flex items-center justify-center font-extrabold`}>
      {restaurantName.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function PhotoMini({
  product,
  className,
  emptyClassName,
  tone = "light",
}: {
  product: TemplatePreviewProduct;
  className: string;
  emptyClassName: string;
  tone?: "light" | "dark";
}) {
  if (product.image_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={product.image_url} alt="" className={`${className} object-cover`} />;
  }
  return (
    <span
      className={`${emptyClassName} flex items-center justify-center px-1 text-center text-[11px] font-semibold leading-tight ${
        tone === "dark" ? "bg-ink-800 text-ink-100" : "bg-cream-100 text-ink-700"
      }`}
    >
      Sem foto
    </span>
  );
}

function OrderPill({ variant }: { variant: "outline" | "solid" }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full py-1 pl-2.5 pr-1 text-[11px] font-bold ${
        variant === "outline"
          ? "border-2 border-[var(--menu-primary-strong)] bg-white text-[var(--menu-primary-strong)]"
          : "bg-[var(--menu-primary-strong)] text-white"
      }`}
    >
      Pedir
      <span
        className={`flex h-4 w-4 items-center justify-center rounded-full text-[11px] leading-none ${
          variant === "outline" ? "bg-cream-100" : "bg-white text-ink-950"
        }`}
      >
        +
      </span>
    </span>
  );
}

function ProductText({
  product,
  dark = false,
  priceClassName,
  buttonVariant,
}: {
  product: TemplatePreviewProduct;
  dark?: boolean;
  priceClassName: string;
  buttonVariant: "outline" | "solid";
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className={`line-clamp-1 text-[13px] font-bold leading-snug sm:text-sm ${dark ? "text-white" : "text-ink-950"}`}>
        {product.name}
      </span>
      {product.description && (
        <span className={`hidden text-xs leading-snug sm:line-clamp-1 ${dark ? "text-ink-100" : "text-ink-600"}`}>
          {product.description}
        </span>
      )}
      <span className="mt-0.5 flex items-center justify-between gap-2 sm:mt-1">
        <span className={`text-[13px] font-extrabold tabular-nums sm:text-sm ${priceClassName}`}>
          {formatBRL(product.price_cents)}
        </span>
        <OrderPill variant={buttonVariant} />
      </span>
    </span>
  );
}

function Leaf({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M20 4C10 4 4 10 4 20c10 0 16-6 16-16ZM6.5 17.5C8 12 12 8 17.5 6.5 16 12 12 16 6.5 17.5Z" />
    </svg>
  );
}

export function TemplatePreview({
  slug,
  restaurantName,
  logoUrl,
  bannerUrl,
  primaryColor,
  typography,
  product,
}: TemplatePreviewProps) {
  const spec = templatePreviewSpec(slug);
  const primary = isValidHexColor(primaryColor) ? primaryColor : "#292524";
  const style = {
    ...menuColorVars(primary),
    fontFamily: typographyFontStack(typography),
  } as CSSProperties;
  const category = product?.category_name ?? null;

  const shell = (backgroundClass: string, children: React.ReactNode) => (
    <span
      aria-hidden="true"
      data-template-preview={spec.variant}
      className={`block min-w-0 overflow-hidden rounded-2xl border border-ink-200 text-left ${backgroundClass}`}
      style={style}
    >
      {children}
    </span>
  );

  if (spec.variant === "premium") {
    return shell(
      "bg-ink-950 text-white",
      <>
        {bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bannerUrl} alt="" className="h-8 w-full object-cover sm:h-12" />
        )}
        <span className="block px-3 pb-3 pt-3 sm:px-4 sm:pb-4 sm:pt-4 text-center">
          <LogoMark
            logoUrl={logoUrl}
            restaurantName={restaurantName}
            className="mx-auto h-9 w-9 rounded-full sm:h-12 sm:w-12 ring-2 ring-white"
            fallbackClassName="bg-[var(--menu-primary-strong)] text-sm text-white sm:text-lg"
          />
          <span className="mt-1.5 block text-[10px] sm:mt-2 font-extrabold uppercase tracking-[0.3em] text-[var(--menu-primary-on-dark)]">
            Cardápio
          </span>
          <span className="mt-1 line-clamp-2 block break-words text-base font-extrabold sm:text-xl leading-tight tracking-tight text-white">
            {restaurantName}
          </span>
          {category && (
            <span className="mt-2 flex items-center gap-2 sm:mt-3">
              <span className="h-px flex-1 bg-ink-700" />
              <span className="line-clamp-1 min-w-0 text-[11px] font-extrabold uppercase tracking-[0.18em] text-white">
                {category}
              </span>
              <span className="h-px flex-1 bg-ink-700" />
            </span>
          )}
          {product && (
            <span className="mt-2 block overflow-hidden rounded-2xl sm:mt-3 border border-ink-700 bg-ink-900 text-left">
              <PhotoMini product={product} tone="dark" className="h-12 w-full sm:h-20" emptyClassName="h-9 w-full sm:h-12" />
              <span className="block p-2.5 sm:p-3">
                <ProductText product={product} dark priceClassName="text-[var(--menu-primary-on-dark)]" buttonVariant="solid" />
              </span>
            </span>
          )}
        </span>
      </>,
    );
  }

  if (spec.variant === "fast_food") {
    return shell(
      "bg-cream-50 text-ink-950",
      <>
        <span className="block bg-[var(--menu-primary-strong)] px-3 pb-2.5 pt-2.5 sm:px-4 sm:pb-3.5 sm:pt-3.5 text-white">
          <span className="flex items-center gap-2.5 sm:gap-3">
            <LogoMark
              logoUrl={logoUrl}
              restaurantName={restaurantName}
              className="h-9 w-9 shrink-0 sm:h-11 sm:w-11 rounded-2xl bg-white p-0.5"
              fallbackClassName="bg-white text-base text-[var(--menu-primary-strong)]"
            />
            <span className="min-w-0">
              <span className="inline-block rounded-md bg-ink-950 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white">
                Cardápio
              </span>
              <span className="mt-1 line-clamp-2 block break-words text-base font-black sm:text-lg uppercase leading-[1.05] tracking-tight">
                {restaurantName}
              </span>
            </span>
          </span>
        </span>
        {bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bannerUrl} alt="" className="h-6 w-full object-cover sm:h-9" />
        )}
        <span className="block px-3 pb-3 pt-2.5 sm:px-4 sm:pb-4 sm:pt-3">
          {category && (
            <span className="inline-block max-w-full truncate rounded-xl bg-ink-950 px-2.5 py-1 text-xs font-black uppercase tracking-wide text-white">
              {category}
            </span>
          )}
          {product && (
            <span className="mt-2 flex overflow-hidden sm:mt-2.5 rounded-2xl border border-ink-200 bg-white shadow-soft">
              <PhotoMini product={product} className="h-full min-h-14 w-14 sm:min-h-20 sm:w-20 shrink-0" emptyClassName="h-14 w-14 shrink-0 sm:h-16 sm:w-16" />
              <span className="flex min-w-0 flex-1 p-2 sm:p-2.5">
                <ProductText product={product} priceClassName="text-[var(--menu-primary-strong)]" buttonVariant="solid" />
              </span>
            </span>
          )}
        </span>
      </>,
    );
  }

  if (spec.variant === "natural") {
    return shell(
      "bg-cream-50 text-ink-950",
      <>
        {bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bannerUrl} alt="" className="mx-2.5 mt-2.5 h-8 w-[calc(100%-1.25rem)] sm:mx-3 sm:mt-3 sm:h-12 sm:w-[calc(100%-1.5rem)] rounded-2xl object-cover" />
        )}
        <span className="block px-3 pb-3 pt-3 sm:px-4 sm:pb-4 sm:pt-4 text-center">
          <LogoMark
            logoUrl={logoUrl}
            restaurantName={restaurantName}
            className="mx-auto h-9 w-9 rounded-full sm:h-12 sm:w-12 p-0.5 shadow-soft ring-2 ring-[var(--menu-primary-strong)]"
            imgClassName="bg-white"
            fallbackClassName="bg-[var(--menu-primary-strong)] text-sm text-white sm:text-lg"
          />
          <span className="mt-1.5 flex items-center justify-center sm:mt-2 gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.26em] text-[var(--menu-primary-strong)]">
            <Leaf className="h-3 w-3" />
            Cardápio
            <Leaf className="h-3 w-3 -scale-x-100" />
          </span>
          <span className="mt-1 line-clamp-2 block break-words text-base font-extrabold sm:text-xl leading-tight tracking-tight">
            {restaurantName}
          </span>
          {category && (
            <span className="mt-2 flex items-center gap-2 text-left sm:mt-3">
              <span className="flex h-5 w-5 shrink-0 sm:h-6 sm:w-6 items-center justify-center rounded-full rounded-br-2xl bg-cream-100 text-[var(--menu-primary-strong)]">
                <Leaf className="h-3.5 w-3.5" />
              </span>
              <span className="line-clamp-1 min-w-0 text-sm font-extrabold sm:text-base tracking-tight">{category}</span>
              <span className="h-px flex-1 bg-ink-200" />
            </span>
          )}
          {product && (
            <span className="mt-2 block rounded-2xl sm:mt-2.5 border border-ink-200 bg-white p-2 text-left shadow-soft">
              <PhotoMini product={product} className="h-12 w-full rounded-xl sm:h-20" emptyClassName="h-9 w-full rounded-xl sm:h-12" />
              <span className="block px-1 pb-0.5 pt-2 sm:pb-1 sm:pt-2.5">
                <ProductText product={product} priceClassName="text-[var(--menu-primary-strong)]" buttonVariant="solid" />
              </span>
            </span>
          )}
        </span>
      </>,
    );
  }

  // Minimal: editorial, branco, categorias numeradas, sem cartão.
  return shell(
    "bg-white text-ink-950",
    <>
      {bannerUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={bannerUrl} alt="" className="h-8 w-full object-cover sm:h-12" />
      )}
      <span className="block px-3 pb-3 pt-3 sm:px-4 sm:pb-4 sm:pt-4">
        <span className="flex items-start gap-2.5 sm:gap-3">
          <LogoMark
            logoUrl={logoUrl}
            restaurantName={restaurantName}
            className="h-9 w-9 shrink-0 sm:h-11 sm:w-11 rounded-full ring-1 ring-ink-200"
            fallbackClassName="bg-[var(--menu-primary-strong)] text-base text-white"
          />
          <span className="min-w-0">
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.28em] text-[var(--menu-primary-strong)]">
              Cardápio
            </span>
            <span className="mt-1 line-clamp-2 block break-words text-lg font-extrabold sm:text-[22px] leading-[1.05] tracking-tight">
              {restaurantName}
            </span>
          </span>
        </span>
        {category && (
          <span className="mt-2.5 flex items-baseline gap-2 sm:mt-3.5">
            <span className="text-xs font-extrabold tabular-nums text-[var(--menu-primary-strong)]">01</span>
            <span className="line-clamp-1 min-w-0 text-sm font-extrabold sm:text-base tracking-tight">{category}</span>
            <span className="h-px flex-1 bg-ink-100" />
          </span>
        )}
        {product && (
          <span className="mt-0.5 flex gap-2.5 border-b border-ink-100 py-2 sm:mt-1 sm:gap-3 sm:py-3">
            <PhotoMini product={product} className="h-12 w-12 shrink-0 rounded-2xl sm:h-16 sm:w-16" emptyClassName="h-10 w-10 shrink-0 rounded-2xl sm:h-12 sm:w-12" />
            <ProductText product={product} priceClassName="text-[var(--menu-primary-strong)]" buttonVariant="outline" />
          </span>
        )}
      </span>
    </>,
  );
}
