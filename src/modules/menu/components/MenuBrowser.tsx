"use client";

/**
 * FOOD MENU - navegador do cardapio + FOOD ORDER.
 * Delega a renderizacao ao template do restaurante e concentra o
 * carrinho/checkout (OrderCart): botao Pedir nos 4 templates, modal
 * de adicionais, carrinho persistente e envio do pedido ao servidor,
 * que recalcula precos do banco. Modo mesa quando a URL traz
 * ?mesa=N&qr=TOKEN (validacao do token e no servidor).
 *
 * UX do cliente (2026-12-15): faixa de mesa FIXA durante toda a compra
 * (menu, carrinho e checkout), visualizacao lista/grade salva no
 * aparelho, voltar do navegador fecha o modal em vez de sair do site,
 * e o ultimo cardapio (com mesa/QR) fica salvo para o acompanhamento
 * voltar exatamente para ca.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { formatBRL } from "@/lib/format";
import { filterMenuCategories, isValidHexColor, templateVariant, typographyFontStack } from "@/modules/menu/helpers";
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

const TEMPLATE_COMPONENTS: Record<TemplateVariant, (props: TemplateProps) => React.ReactNode> = {
  minimal: MinimalMenu,
  premium: PremiumMenu,
  fast_food: FastFoodMenu,
  natural: NaturalMenu,
};

/** Padrao de visualizacao por template; a escolha do cliente vence. */
const DEFAULT_VIEW: Record<TemplateVariant, MenuViewMode> = {
  minimal: "list",
  premium: "list",
  fast_food: "grid",
  natural: "list",
};

/**
 * Voltar do navegador/celular fecha o modal aberto em vez de sair do
 * site (o cliente perdia o checkout e ia parar em outra aba). Ao abrir,
 * empilha um estado no historico; popstate fecha; fechar pelo botao
 * consome esse estado sem deixar lixo no historico.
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
  const style = {
    "--menu-primary": primary,
    "--menu-secondary": secondary,
    "--menu-font": typographyFontStack(branding?.typography),
    // Altura da faixa fixa de mesa: a barra de categorias gruda abaixo dela.
    "--menu-sticky-top": isTable ? "2.25rem" : "0px",
    fontFamily: "var(--menu-font)",
  } as CSSProperties;
  const orderSettings = useMemo(
    () => parseOrderSettings(data.settings?.menu_options),
    [data.settings?.menu_options],
  );

  const [viewMode, setViewMode] = useState<MenuViewMode>(DEFAULT_VIEW[variant]);
  useEffect(() => {
    try {
      const saved = parseMenuViewMode(
        window.localStorage.getItem(menuViewStorageKey(data.tenant.slug)),
      );
      if (saved) setViewMode(saved);
      // Ultimo cardapio (com mesa/QR) para voltar do acompanhamento.
      window.localStorage.setItem(
        lastMenuStorageKey(data.tenant.slug),
        window.location.pathname + window.location.search,
      );
    } catch {
      /* sem storage: padrao do template */
    }
  }, [data.tenant.slug]);

  function changeViewMode(mode: MenuViewMode) {
    setViewMode(mode);
    try {
      window.localStorage.setItem(menuViewStorageKey(data.tenant.slug), mode);
    } catch {
      /* preferencia so nesta visita */
    }
  }

  useBackButtonClose(cartOpen, () => setCartOpen(false));
  useBackButtonClose(selected !== null, () => setSelected(null));

  const filtered = useMemo(() => filterMenuCategories(data.categories, query), [data.categories, query]);
  const Template = TEMPLATE_COMPONENTS[variant];

  return (
    <div style={style}>
      <CustomerAccountBar tenantSlug={data.tenant.slug} />
      {isTable && (
        <div
          className="sticky top-0 z-40 flex h-9 items-center justify-center bg-ink-950 px-4 text-sm font-bold text-white"
          role="status"
        >
          Mesa {tableNumber} — pedido para esta mesa
        </div>
      )}
      <Template
        data={data}
        categories={filtered}
        query={query}
        onQueryChange={setQuery}
        onAddProduct={setSelected}
        orderingEnabled={orderSettings.accepting}
        viewMode={viewMode}
        onViewModeChange={changeViewMode}
      />
      {!orderSettings.accepting && (
        <p className="fixed inset-x-0 bottom-20 z-20 mx-auto w-fit rounded-full bg-ink-950 px-4 py-2.5 text-sm font-bold text-white shadow-pop">
          Pedidos pausados no momento
        </p>
      )}
      {cart.count > 0 && !cartOpen && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed inset-x-4 bottom-24 z-30 mx-auto flex min-h-14 max-w-lg items-center justify-between rounded-full bg-[var(--menu-primary)] px-6 py-3.5 font-extrabold text-white shadow-pop transition-transform active:scale-[0.99]"
        >
          <span>
            Ver pedido · {cart.count} {cart.count === 1 ? "item" : "itens"}
            {isTable ? ` · Mesa ${tableNumber}` : ""}
          </span>
          <span>{formatBRL(cart.subtotalCents)}</span>
        </button>
      )}
      {selected && (
        <ProductOrderModal
          product={selected}
          groups={data.addonsByProduct[selected.id] ?? []}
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
          onClose={() => setCartOpen(false)}
          onSetQuantity={cart.setQuantity}
          onRemove={cart.remove}
          onPlaced={(publicToken) => {
            cart.clear();
            window.location.href = `/pedido/${publicToken}`;
          }}
        />
      )}
    </div>
  );
}
