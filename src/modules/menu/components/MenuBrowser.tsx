"use client";

/**
 * FOOD MENU - navegador do cardápio + FOOD ORDER.
 * Delega a renderização ao template do restaurante e concentra o
 * carrinho/checkout (OrderCart): botão Pedir nos 4 templates, modal
 * de adicionais, carrinho persistente e envio do pedido ao servidor,
 * que recalcula preços do banco. Modo mesa quando a URL traz
 * ?mesa=N&qr=TOKEN (validação do token é no servidor).
 *
 * UX do cliente (2026-12-15): faixa de mesa FIXA durante toda a compra
 * (menu, carrinho e checkout), visualização lista/grade salva no
 * aparelho, voltar do navegador fecha o modal em vez de sair do site,
 * e o último cardápio (com mesa/QR) fica salvo para o acompanhamento
 * voltar exatamente para cá.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { formatBRL } from "@/lib/format";
import { buildInstagramUrl, buildWhatsAppUrl, filterMenuCategories, isValidHexColor, menuColorVars, normalizeExternalUrl, templateVariant, typographyFontStack } from "@/modules/menu/helpers";
import type { MenuData, MenuProduct, TemplateVariant } from "@/modules/menu/types";
import { MinimalMenu } from "@/modules/menu/components/templates/minimal";
import { PremiumMenu } from "@/modules/menu/components/templates/premium";
import { FastFoodMenu } from "@/modules/menu/components/templates/fastFood";
import { NaturalMenu } from "@/modules/menu/components/templates/natural";
import type { TemplateProps } from "@/modules/menu/components/templates/shared";
import {
  lastMenuStorageKey,
  menuViewStorageKey,
  parseMenuViewMode,
  type MenuViewMode,
} from "@/modules/orders/customer";
import { parseOrderSettings } from "@/modules/orders/pricing";
import { CartDrawer, ProductOrderModal, useCart } from "@/modules/orders/components/OrderCart";
import { CustomerAccountBar } from "@/modules/menu/components/CustomerAccountBar";
import { ActiveOrderBar } from "@/modules/menu/components/ActiveOrderBar";
import {
  activeOrderStorageKey,
  ORDER_HISTORY_KEY,
  parseOrderHistory,
  serializeSavedOrder,
  upsertOrderHistory,
} from "@/modules/orders/customer";

const TEMPLATE_COMPONENTS: Record<TemplateVariant, (props: TemplateProps) => React.ReactNode> = {
  minimal: MinimalMenu,
  premium: PremiumMenu,
  fast_food: FastFoodMenu,
  natural: NaturalMenu,
};

/** Padrão de visualização por template; a escolha do cliente vence. */
const DEFAULT_VIEW: Record<TemplateVariant, MenuViewMode> = {
  minimal: "list",
  premium: "list",
  fast_food: "grid",
  natural: "list",
};

/**
 * Voltar do navegador/celular fecha o modal aberto em vez de sair do
 * site (o cliente perdia o checkout e ia parar em outra aba). Ao abrir,
 * empilha um estado no histórico; popstate fecha; fechar pelo botão
 * consome esse estado sem deixar lixo no histórico.
 */
function useBackButtonClose(open: boolean, onClose: () => void) {
  const pushedRef = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    window.history.pushState({ katagrowthModal: true }, "");
    pushedRef.current = true;
    const onPop = () => {
      pushedRef.current = false;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (pushedRef.current) {
        pushedRef.current = false;
        window.history.back();
      }
    };
  }, [open ]);
}

export function MenuBrowser({
  data,
  tableNumber = null,
  qrToken = null,
}: {
  data: MenuData;
  tableNumber?: number | null;
  qrToken?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MenuProduct | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const cart = useCart(data.tenant.slug);
  const branding = data.branding;
  const variant = templateVariant(branding?.template_slug);
  const primary = isValidHexColor(branding?.primary_color) ? branding.primary_color : "#292524";
  const secondary = isValidHexColor(branding?.secondary_color) ? branding.secondary_color : "#a8a29e";
  const isTable = tableNumber !== null && !!qrToken;
  // Mesa identificada pelo QR (0022): miniatura do local + area na
  // faixa fixa, sem poluir — so aparece se houver foto/area cadastrada.
  const identifiedTable = isTable
    ? data.tables.find((t) => t.number === tableNumber) ?? null
    : null;
  const style = {
    // Cor do restaurante + variantes com contraste WCAG AA garantido
    // (strong/on-dark/on-primary): texto nunca fica ilegível sobre a
    // cor escolhida, mesmo se ela for clara demais.
    ...menuColorVars(primary),
    "--menu-secondary": secondary,
    "--menu-font": typographyFontStack(branding?.typography),
    // Altura da faixa fixa de mesa: a barra de categorias gruda abaixo dela.
    "--menu-sticky-top": isTable ? "calc(2.25rem + var(--active-order-h, 0px))" : "var(--active-order-h, 0px)",
    fontFamily: "var(--menu-font)",
  } as CSSProperties;
  const orderSettings = useMemo(
    () => parseOrderSettings(data.settings?.menu_options),
    [data.settings?.menu_options],
  );
  // Sem barra fixa de contatos, o carrinho cola no rodape (com area
  // segura); com barra, flutua acima dela para não cobrir os botoes.
  const hasContactBar = Boolean(
    buildWhatsAppUrl(data.settings?.contacts?.whatsapp) ||
      buildInstagramUrl(data.settings?.contacts?.instagram) ||
      normalizeExternalUrl(data.settings?.external_links?.delivery_url),
  );

  const [viewMode, setViewMode] = useState<MenuViewMode>(DEFAULT_VIEW[variant]);
  useEffect(() => {
    try {
      const saved = parseMenuViewMode(
        window.localStorage.getItem(menuViewStorageKey(data.tenant.slug)),
      );
      if (saved) setViewMode(saved);
      // Último cardápio (com mesa/QR) para voltar do acompanhamento.
      window.localStorage.setItem(
        lastMenuStorageKey(data.tenant.slug),
        window.location.pathname + window.location.search,
      );
    } catch {
      /* sem storage: padrão do template */
    }
  }, [data.tenant.slug]);

  function changeViewMode(mode: MenuViewMode) {
    setViewMode(mode);
    try {
      window.localStorage.setItem(menuViewStorageKey(data.tenant.slug), mode);
    } catch {
      /* preferência só nesta visita */
    }
  }

  useBackButtonClose(cartOpen, () => setCartOpen(false));
  useBackButtonClose(selected !== null, () => setSelected(null));

  const filtered = useMemo(() => filterMenuCategories(data.categories, query), [data.categories, query]);
  const Template = TEMPLATE_COMPONENTS[variant];

  return (
    <div style={style} className="min-w-0 overflow-x-clip">
      <CustomerAccountBar tenantSlug={data.tenant.slug} tone={variant === "premium" ? "dark" : "light"} tableNumber={tableNumber} qrToken={qrToken} />
      <ActiveOrderBar tenantSlug={data.tenant.slug} />
      {isTable && (
        <div
          className="sticky top-[var(--active-order-h,0px)] z-40 flex h-9 items-center justify-center gap-2 bg-ink-950 px-4 text-sm font-bold text-white shadow-[0_10px_24px_-18px_rgba(0,0,0,0.7)]"
          role="status"
        >
          {identifiedTable?.image_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={identifiedTable.image_url}
              alt=""
              aria-hidden="true"
              className="h-7 w-7 shrink-0 rounded-md object-cover"
            />
          ) : (
            <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-white px-1 text-xs font-black text-ink-950" aria-hidden="true">
              {tableNumber}
            </span>
          )}
          <span className="min-w-0 truncate">Mesa {tableNumber} — pedido para esta mesa</span>
          {identifiedTable?.area_name && (
            <span className="shrink-0 rounded-[6px] bg-white px-2 py-0.5 font-bold text-ink-950 text-xs font-bold text-white">
              {identifiedTable.area_name}
            </span>
          )}
        </div>
      )}
      <Template
        data={data}
        categories={filtered}
        query={query}
        onQueryChange={setQuery}
        onAddProduct={setSelected}
        orderingEnabled={orderSettings.accepting}
        orderInfo={{
          etaMinutes: orderSettings.etaMinutes,
          deliveryFeeCents: orderSettings.deliveryFeeCents,
          minOrderCents: orderSettings.minOrderCents,
        }}
        viewMode={viewMode}
        onViewModeChange={changeViewMode}
      />
      {!orderSettings.accepting && (
        <p className={`kg-rise fixed inset-x-4 z-20 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center justify-center gap-2 rounded-[10px] bg-ink-950 px-4 py-2.5 text-center text-sm font-bold text-white shadow-[0_16px_36px_-16px_rgba(0,0,0,0.65)] ${hasContactBar ? "bottom-20" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"}`} role="status">
          <span className="h-2 w-2 rounded-full bg-amber-300" aria-hidden="true" />
          Pedidos pausados no momento
        </p>
      )}
      {cart.count > 0 && !cartOpen && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className={`kg-rise fixed inset-x-4 z-30 mx-auto flex min-h-[3.75rem] max-w-lg items-center justify-between gap-3 rounded-[4px_16px_16px_16px] bg-[var(--menu-primary-strong,#146c3e)] py-2 pl-4 pr-2 text-left font-extrabold text-white shadow-[0_20px_40px_-16px_rgba(0,0,0,0.6)] transition hover:brightness-110 active:scale-[0.99] ${hasContactBar ? "bottom-24" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-white text-sm font-black text-ink-950" aria-hidden="true">
              {cart.count}
            </span>
            <span className="min-w-0 truncate">
              Ver pedido · {cart.count} {cart.count === 1 ? "item" : "itens"}
              {isTable ? ` · Mesa ${tableNumber}` : ""}
            </span>
          </span>
          <span className="shrink-0 kg-price rounded-[6px] bg-ink-950 px-3.5 py-2 text-white">{formatBRL(cart.subtotalCents)}</span>
        </button>
      )}
      {selected && (
        <ProductOrderModal
          product={selected}
          groups={data.addonsByProduct[selected.id] ?? []}
          brandColor={primary}
          onClose={() => setSelected(null)}
          onConfirm={(line) => {
            cart.add(line);
            setSelected(null);
            setCartOpen(true);
          }}
        />
      )}
      {cartOpen && (
        <CartDrawer
          lines={cart.lines}
          subtotalCents={cart.subtotalCents}
          settings={orderSettings}
          tenantSlug={data.tenant.slug}
          tableNumber={tableNumber}
          qrToken={qrToken}
          tables={data.tables ?? []}
          deliveryZones={data.deliveryZones ?? []}
          brandColor={primary}
          onClose={() => setCartOpen(false)}
          onSetQuantity={cart.setQuantity}
          onRemove={cart.remove}
          onPlaced={(publicToken) => {
            cart.clear();
            // Pedido salvo no aparelho: faixa "Acompanhar pedido" no
            // cardápio e histórico em "Meus pedidos" (sem login).
            try {
              const saved = {
                token: publicToken,
                tenantSlug: data.tenant.slug,
                shortCode: null,
                placedAt: new Date().toISOString(),
              };
              window.localStorage.setItem(
                activeOrderStorageKey(data.tenant.slug),
                serializeSavedOrder(saved),
              );
              window.localStorage.setItem(
                ORDER_HISTORY_KEY,
                JSON.stringify(
                  upsertOrderHistory(
                    parseOrderHistory(window.localStorage.getItem(ORDER_HISTORY_KEY)),
                    saved,
                  ),
                ),
              );
            } catch {
              /* sem storage: acompanhamento segue pelo link */
            }
            window.location.href = `/pedido/${publicToken}`;
          }}
        />
      )}
    </div>
  );
}
