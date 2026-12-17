"use client";

/**
 * FOOD MENU — peças compartilhadas dos 4 templates (Fase 6).
 * Busca, chips, contatos, rodapé, foto e selos são os mesmos em todos
 * os templates: o que muda é o layout, a hierarquia, a grade e o
 * tratamento da foto (ver minimal.tsx, premium.tsx, fastFood.tsx e
 * natural.tsx). `tone="dark"` adapta as peças ao template Premium
 * (fundo escuro); a cor do restaurante manda nos destaques, sempre na
 * variante com contraste garantido (--menu-primary-strong/on-dark). Nenhuma peça aqui cria ação de pedido
 * além do botão Pedir (FOOD ORDER).
 */
import { useEffect, useRef, useState } from "react";
import { formatBRL } from "@/lib/format";
import type { MenuCategoryWithProducts, MenuData, MenuProduct, MenuSettings } from "@/modules/menu/types";
import {
  MENU_PLATFORM_CREDIT,
  buildInstagramUrl,
  buildWhatsAppUrl,
  normalizeExternalUrl,
  restaurantOpenStatus,
} from "@/modules/menu/helpers";
import { categoryAnchorId, type MenuViewMode } from "@/modules/orders/customer";

/** Props que todo template recebe do MenuBrowser (busca já filtrada). */
export interface TemplateProps {
  data: MenuData;
  /** Categorias após o filtro da busca (vazias somem). */
  categories: MenuCategoryWithProducts[];
  query: string;
  onQueryChange: (query: string) => void;
  /** Abre o modal de pedido do produto (FOOD ORDER). */
  onAddProduct: (product: MenuProduct) => void;
  /** Restaurante aceitando pedidos (config do Manager). */
  orderingEnabled: boolean;
  /**
   * Dados reais de pedido p/ o cabeçalho estilo iFood (config do
   * Manager): tempo estimado, taxa de entrega e pedido mínimo.
   * null/0 = não cadastrado — o cabeçalho não inventa valor.
   */
  orderInfo: {
    etaMinutes: number | null;
    deliveryFeeCents: number;
    minOrderCents: number;
  };
  /** Visualização escolhida pelo cliente: lista ou grade. */
  viewMode: MenuViewMode;
  onViewModeChange: (mode: MenuViewMode) => void;
}

export type MenuTone = "light" | "dark";

/**
 * Largura do cardápio público (auditoria comercial 2026-12-16):
 * celular igual ao de antes (teto 672px, que em 320–480 nem aparece);
 * tablet aproveita a tela (768px em md), desktop abre para 1024px
 * (lg) e 1152px (xl) com grade/lista em mais colunas nos templates —
 * o texto de cada produto continua em coluna curta, sem esticar.
 * Cabeçalho, corpo, contatos, rodapé e barra de conta usam a mesma
 * largura para alinhar. Sem rolagem horizontal: teto sempre com
 * padding lateral do template.
 */
export const MENU_CONTAINER_CLASS =
  "mx-auto w-full max-w-2xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl";


/**
 * Botão de pedir: só para item disponível e pedidos abertos.
 * `solid` = preenchido na cor do restaurante (Premium/Fast/Natural);
 * `outline` = contorno editorial (Minimal).
 */
export function AddToCartButton({
  product,
  orderingEnabled,
  onAddProduct,
  className = "",
  variant = "solid",
}: {
  product: MenuProduct;
  orderingEnabled: boolean;
  onAddProduct: (product: MenuProduct) => void;
  className?: string;
  variant?: "solid" | "outline";
}) {
  if (!product.is_available || !orderingEnabled) return null;
  const style =
    variant === "outline"
      ? "border-2 border-[var(--menu-primary-strong,#146c3e)] bg-white text-[var(--menu-primary-strong,#146c3e)] hover:bg-[var(--menu-primary-strong,#146c3e)] hover:text-white"
      : "border border-white/50 bg-[var(--menu-primary-strong,#146c3e)] text-white shadow-[0_8px_20px_-10px_rgba(0,0,0,0.55)] hover:brightness-110";
  return (
    <button
      type="button"
      onClick={(event) => {
        // O card inteiro também abre o produto (estilo iFood); o botão
        // não pode disparar os dois cliques.
        event.stopPropagation();
        onAddProduct(product);
      }}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] py-2 pl-4 pr-2 text-sm font-bold transition active:scale-95 ${style} ${className}`}
      aria-label={`Pedir ${product.name}`}
    >
      Pedir
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-[6px] text-base leading-none ${
          variant === "outline" ? "bg-[color-mix(in_srgb,var(--menu-primary)_12%,transparent)]" : "bg-white text-ink-950"
        }`}
        aria-hidden="true"
      >
        +
      </span>
    </button>
  );
}

/**
 * Card inteiro tocável abrindo o modal do produto (padrão iFood):
 * só item disponível com pedidos abertos; o botão Pedir continua
 * sendo o caminho de teclado/leitor de tela. Indisponível ou pedidos
 * pausados = card sem ação, como antes.
 */
export function productCardOpenProps(
  product: MenuProduct,
  orderingEnabled: boolean,
  onAddProduct: (product: MenuProduct) => void,
): { onClick?: () => void; className: string } {
  if (!product.is_available || !orderingEnabled) return { className: "" };
  return { onClick: () => onAddProduct(product), className: "cursor-pointer" };
}

export function MenuSearchInput({
  query,
  onQueryChange,
  tone = "light",
}: {
  query: string;
  onQueryChange: (q: string) => void;
  tone?: MenuTone;
}) {
  const dark = tone === "dark";
  return (
    <label className="relative block">
      <span className="sr-only">Buscar no cardápio</span>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className={`pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 ${dark ? "text-ink-200" : "text-ink-600"}`}
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Buscar no cardápio…"
        className={`min-h-12 w-full rounded-[10px] py-2.5 pl-11 text-base shadow-[0_1px_2px_rgba(23,33,28,0.06)] outline-none transition-shadow focus:ring-2 ${query ? "pr-12" : "pr-4"} ${
          dark
            ? "border border-ink-600 bg-ink-900 text-white placeholder:text-ink-200 focus:border-[var(--menu-primary-on-dark,#ffffff)] focus:ring-[var(--menu-primary-on-dark,#ffffff)]"
            : "border border-ink-300 bg-white text-ink-950 placeholder:text-ink-600 focus:border-[var(--menu-primary-strong,#146c3e)] focus:ring-[var(--menu-primary-strong,#146c3e)]"
        }`}
      />
      {query && (
        <button
          type="button"
          onClick={() => onQueryChange("")}
          aria-label="Limpar busca"
          className={`absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[8px] text-base font-bold transition-transform active:scale-95 ${
            dark ? "bg-ink-800 text-white" : "bg-ink-100 text-ink-900"
          }`}
        >
          ✕
        </button>
      )}
    </label>
  );
}

/**
 * Barra fixa do cardápio (UX 2026-12-15): busca acessível, chips de
 * categoria com rolagem horizontal (tocar rola até a seção; a seção
 * visível fica destacada) e alternância lista/grade do cliente.
 * Fica sticky abaixo da faixa de mesa quando houver (--menu-sticky-top
 * definido pelo MenuBrowser). Sem rolagem infinita desorganizada:
 * o cliente sempre sabe onde está e pula direto para a categoria.
 */
export function MenuToolbar({
  categories,
  query,
  onQueryChange,
  viewMode,
  onViewModeChange,
  tone = "light",
}: {
  categories: MenuCategoryWithProducts[];
  query: string;
  onQueryChange: (q: string) => void;
  viewMode: MenuViewMode;
  onViewModeChange: (mode: MenuViewMode) => void;
  tone?: MenuTone;
}) {
  const dark = tone === "dark";
  const [activeId, setActiveId] = useState<string | null>(categories[0]?.id ?? null);
  const chipsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sections = categories
      .map((c) => document.getElementById(categoryAnchorId(c.id)))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id.replace("categoria-", ""));
          }
        }
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [categories]);

  useEffect(() => {
    if (!activeId) return;
    chipsRef.current
      ?.querySelector(`[data-category-chip="${activeId}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [activeId]);

  function goToCategory(id: string) {
    setActiveId(id);
    document
      .getElementById(categoryAnchorId(id))
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const resultCount = categories.reduce((n, c) => n + c.products.length, 0);
  return (
    <div
      className={`sticky z-30 -mx-4 px-4 pb-2.5 pt-3 shadow-[0_12px_28px_-20px_rgba(0,0,0,0.5)] ${
        dark
          ? "border-b-2 border-dashed border-ink-600 bg-ink-950"
          : "border-b-2 border-dashed border-ink-300 bg-white"
      }`}
      style={{ top: "var(--menu-sticky-top, 0px)" }}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 lg:max-w-xl">
          <MenuSearchInput query={query} onQueryChange={onQueryChange} tone={tone} />
        </div>
        <div
          className={`flex shrink-0 overflow-hidden rounded-[10px] border shadow-[0_1px_2px_rgba(23,33,28,0.08)] ${dark ? "border-ink-600" : "border-ink-300"}`}
          role="group"
          aria-label="Visualização do cardápio"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("list")}
            aria-pressed={viewMode === "list"}
            className={`min-h-11 px-3.5 py-2.5 text-sm font-bold transition-colors ${
              viewMode === "list"
                ? "bg-[var(--menu-primary-strong,#146c3e)] text-white"
                : dark
                  ? "bg-ink-900 text-ink-100"
                  : "bg-white text-ink-800"
            }`}
          >
            Lista
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            aria-pressed={viewMode === "grid"}
            className={`min-h-11 px-3.5 py-2.5 text-sm font-bold transition-colors ${
              viewMode === "grid"
                ? "bg-[var(--menu-primary-strong,#146c3e)] text-white"
                : dark
                  ? "bg-ink-900 text-ink-100"
                  : "bg-white text-ink-800"
            }`}
          >
            Grade
          </button>
        </div>
      </div>
      {query.trim() && (
        <p className={`mt-2 text-sm font-semibold ${dark ? "text-ink-100" : "text-ink-700"}`} role="status">
          {resultCount === 0
            ? "Nenhum item encontrado"
            : resultCount === 1
              ? "1 item encontrado"
              : `${resultCount} itens encontrados`}
        </p>
      )}
      {categories.length > 1 && (
        <div
          ref={chipsRef}
          className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="navigation"
          aria-label="Categorias do cardápio"
        >
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              data-category-chip={category.id}
              onClick={() => goToCategory(category.id)}
              aria-current={activeId === category.id ? "true" : undefined}
              className={`min-h-11 max-w-[75vw] shrink-0 truncate rounded-[8px] border px-3.5 py-1.5 text-sm font-semibold transition active:scale-[0.97] ${
                activeId === category.id
                  ? "border-[var(--menu-primary-strong,#146c3e)] bg-[var(--menu-primary-strong,#146c3e)] text-white shadow-[0_8px_18px_-10px_rgba(0,0,0,0.55)]"
                  : dark
                    ? "border-ink-600 bg-ink-900 text-ink-100 hover:border-ink-400"
                    : "border-ink-300 bg-white text-ink-800 shadow-[0_1px_2px_rgba(23,33,28,0.06)] hover:border-ink-400"
              }`}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmptyMenuNotice({ tone = "light" }: { tone?: MenuTone }) {
  return (
    <div
      className={`kg-rise rounded-[4px_16px_16px_16px] border border-dashed px-5 py-10 text-center ${
        tone === "dark" ? "border-ink-600 bg-ink-900 text-ink-100" : "border-ink-300 bg-white text-ink-700"
      }`}
    >
      <p className="text-base font-bold">Cardápio em preparação</p>
      <p className="mt-1.5 text-sm leading-relaxed">
        Este restaurante ainda não publicou itens no cardápio. Volte em breve.
      </p>
    </div>
  );
}

export function NoResultsNotice({ query, tone = "light" }: { query: string; tone?: MenuTone }) {
  return (
    <div
      className={`kg-rise mt-6 rounded-[4px_16px_16px_16px] border border-dashed px-5 py-10 text-center ${
        tone === "dark" ? "border-ink-600 bg-ink-900 text-ink-100" : "border-ink-300 bg-white text-ink-700"
      }`}
      role="status"
    >
      <p className="text-base font-bold">Nada por aqui</p>
      <p className="mt-1.5 text-sm leading-relaxed">
        Nenhum item encontrado para &ldquo;{query}&rdquo;. Tente outra palavra ou limpe a busca.
      </p>
    </div>
  );
}

/**
 * Marca do restaurante no topo do cardápio: a logo real dele quando
 * existe; sem logo enviada, monograma com a inicial do nome na cor do
 * restaurante (contraste calculado) — nunca logo da plataforma nem
 * imagem inventada. `onPrimary` adapta ao cabeçalho chapado do Fast
 * Food (fundo branco, inicial na cor do restaurante).
 */
export function RestaurantLogo({
  logoUrl,
  restaurantName,
  className,
  imgClassName = "",
  textClassName = "text-2xl",
  onPrimary = false,
}: {
  logoUrl: string | null | undefined;
  restaurantName: string;
  className: string;
  /** Fundo só da foto real (o monograma usa a cor do restaurante). */
  imgClassName?: string;
  textClassName?: string;
  onPrimary?: boolean;
}) {
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt={`Logo de ${restaurantName}`} className={`${className} ${imgClassName} object-cover`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} ${textClassName} flex items-center justify-center font-extrabold ${
        onPrimary
          ? "bg-white text-[var(--menu-primary-strong,#146c3e)]"
          : "bg-[var(--menu-primary-strong,#146c3e)] text-white"
      }`}
    >
      {restaurantName.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/**
 * Linha de informações do cabeçalho estilo iFood: status de
 * funcionamento (do horário cadastrado), horário de hoje, tempo
 * estimado, taxa de entrega e pedido mínimo — cada selo só aparece
 * com dado real cadastrado no Manager; sem dado, sem selo (nunca
 * "aberto", tempo ou taxa inventados). `onPrimary` = sobre a faixa
 * chapada na cor do restaurante (Fast Food).
 */
export function MenuInfoChips({
  settings,
  orderInfo,
  tone = "light",
  align = "start",
}: {
  settings: MenuSettings | null;
  orderInfo: TemplateProps["orderInfo"];
  tone?: MenuTone | "onPrimary";
  align?: "start" | "center";
}) {
  const status = restaurantOpenStatus(settings?.opening_hours);
  const chips: { key: string; label: string; dot?: string }[] = [];
  if (status.state !== "unknown") {
    chips.push({
      key: "status",
      label:
        status.state === "open"
          ? `Aberto agora${status.detail ? ` · ${status.detail.toLowerCase()}` : ""}`
          : `Fechado${status.detail ? ` · ${status.detail.toLowerCase()}` : ""}`,
      dot: status.state === "open" ? "bg-emerald-500" : "bg-red-500",
    });
  }
  if (status.today) {
    chips.push({ key: "hours", label: `Hoje ${status.today.open} – ${status.today.close}` });
  }
  if (orderInfo.etaMinutes) {
    chips.push({ key: "eta", label: `~${orderInfo.etaMinutes} min` });
  }
  if (orderInfo.deliveryFeeCents > 0) {
    chips.push({ key: "fee", label: `Entrega ${formatBRL(orderInfo.deliveryFeeCents)}` });
  }
  if (orderInfo.minOrderCents > 0) {
    chips.push({ key: "min", label: `Mínimo ${formatBRL(orderInfo.minOrderCents)}` });
  }
  if (chips.length === 0) return null;
  const chipClass =
    tone === "dark"
      ? "border-ink-600 bg-ink-900 text-ink-100"
      : tone === "onPrimary"
        ? "border-white/60 bg-white text-ink-950"
        : "border-ink-200 bg-white text-ink-800 shadow-[0_1px_2px_rgba(23,33,28,0.06)]";
  return (
    <ul
      className={`flex flex-wrap gap-1.5 ${align === "center" ? "justify-center" : ""}`}
      aria-label="Informações do restaurante"
    >
      {chips.map((chip) => (
        <li
          key={chip.key}
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[13px] font-semibold leading-tight ${chipClass}`}
        >
          {chip.dot && <span className={`h-2 w-2 shrink-0 rounded-full ${chip.dot}`} aria-hidden="true" />}
          {chip.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Foto do produto (primeira imagem aprovada) ou placeholder elegante.
 * Nunca imagem gerada ou falsa: sem foto aprovada, monograma com a
 * inicial do produto sobre fundo tingido da cor do restaurante,
 * COMPACTO (emptyClassName, ver emptyPhotoClass: altura contida em
 * lista e grade) — placeholder gigante não pode ocupar a tela do
 * celular nem empurrar o cardápio, e nada de texto cru no card.
 */
export function ProductPhoto({
  product,
  className,
  emptyClassName,
  tone = "light",
}: {
  product: MenuProduct;
  className: string;
  emptyClassName?: string;
  tone?: MenuTone;
}) {
  if (product.image_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={product.image_url} alt={product.name} loading="lazy" className={`${className} object-cover`} />;
  }
  const initial = product.name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div
      data-empty-photo="compact"
      className={`${emptyClassName ?? className} flex items-center justify-center overflow-hidden ${
        tone === "dark"
          ? "bg-[color-mix(in_srgb,var(--menu-primary)_22%,#1a211d)]"
          : "bg-[color-mix(in_srgb,var(--menu-primary)_12%,#ffffff)]"
      }`}
      aria-hidden="true"
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-[3px_10px_10px_10px] text-base font-extrabold ${
          tone === "dark"
            ? "bg-[color-mix(in_srgb,var(--menu-primary)_35%,#1a211d)] text-[var(--menu-primary-on-dark,#ffffff)]"
            : "bg-white text-[var(--menu-primary-strong,#146c3e)] shadow-soft"
        }`}
      >
        {initial}
      </span>
    </div>
  );
}

/** Selos do produto: Destaque e Indisponível (sempre texto, nunca ação). */
export function ProductBadges({ product, tone = "light" }: { product: MenuProduct; tone?: MenuTone }) {
  return (
    <>
      {product.is_featured && (
        <span className="max-w-full break-words rounded-[6px] border border-amber-300 bg-amber-100 px-2.5 py-1 text-center text-xs font-extrabold uppercase tracking-wide text-amber-900">
          Destaque
        </span>
      )}
      {!product.is_available && (
        <span
          className={`max-w-full break-words rounded-[6px] px-2.5 py-1 text-center text-xs font-extrabold uppercase tracking-wide ${
            tone === "dark" ? "bg-white text-ink-950" : "bg-ink-950 text-white"
          }`}
        >
          Indisponível
        </span>
      )}
    </>
  );
}

/**
 * Barra fixa de contatos: só os botões que o restaurante configurou.
 * Sem link configurado, sem botão e sem barra.
 */
export function ContactBar({ settings, tone = "light" }: { settings: MenuSettings | null; tone?: MenuTone }) {
  const whatsappUrl = buildWhatsAppUrl(settings?.contacts?.whatsapp);
  const instagramUrl = buildInstagramUrl(settings?.contacts?.instagram);
  const deliveryUrl = normalizeExternalUrl(settings?.external_links?.delivery_url);
  if (!whatsappUrl && !instagramUrl && !deliveryUrl) return null;
  const dark = tone === "dark";
  return (
    <nav
      aria-label="Contatos do restaurante"
      className={`fixed inset-x-0 bottom-0 z-10 shadow-[0_-12px_28px_-22px_rgba(0,0,0,0.55)] ${
        dark ? "border-t-2 border-dashed border-ink-600 bg-ink-950" : "border-t-2 border-dashed border-ink-300 bg-white"
      }`}
    >
      <div className={`${MENU_CONTAINER_CLASS} flex gap-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3`}>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-12 min-w-0 flex-1 items-center justify-center rounded-[10px] bg-brand-600 px-2 py-2.5 text-center text-sm font-bold text-white shadow-[0_8px_18px_-10px_rgba(20,108,62,0.7)] transition hover:bg-brand-700 active:scale-[0.98]"
          >
            WhatsApp
          </a>
        )}
        {instagramUrl && (
          <a
            href={instagramUrl}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-[10px] px-2 py-2.5 text-center text-sm font-bold transition-transform active:scale-[0.98] ${
              dark ? "bg-white text-ink-950" : "bg-ink-950 text-white"
            }`}
          >
            Instagram
          </a>
        )}
        {deliveryUrl && (
          <a
            href={deliveryUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full bg-[var(--menu-primary-strong,#146c3e)] px-2 py-2.5 text-center text-sm font-bold text-white transition-transform active:scale-[0.98]"
          >
            Delivery
          </a>
        )}
      </div>
    </nav>
  );
}

/**
 * Rodapé do cardápio público: só o crédito discreto da plataforma.
 * A marca em destaque é a do restaurante (nome, logo e banner no
 * topo); "KataGrowth" não vira título, selo nem nome de template na
 * frente do cliente.
 */
export function MenuFooterNote({ tone = "light" }: { tone?: MenuTone }) {
  return (
    <footer
      className={`${MENU_CONTAINER_CLASS} px-4 pt-8 text-center text-xs leading-relaxed ${
        tone === "dark" ? "text-ink-200" : "text-ink-600"
      }`}
    >
      <p className="flex items-center justify-center gap-2"><span className="kg-marker" aria-hidden="true" />{MENU_PLATFORM_CREDIT}</p>
    </footer>
  );
}
