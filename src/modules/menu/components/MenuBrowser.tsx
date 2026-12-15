"use client";

/**
 * FOOD MENU - navegador do cardapio + FOOD ORDER.
 * Delega a renderizacao ao template do restaurante e concentra o
 * carrinho/checkout (OrderCart): botao Pedir nos 4 templates, modal
 * de adicionais, carrinho persistente e envio do pedido ao servidor,
 * que recalcula precos do banco. Modo mesa quando a URL traz
 * ?mesa=N&qr=TOKEN (validacao do token e no servidor).
 */
import { useMemo, useState, type CSSProperties } from "react";
import { formatBRL } from "@/lib/format";
import { filterMenuCategories, isValidHexColor, templateVariant, typographyFontStack } from "@/modules/menu/helpers";
import type { MenuData, MenuProduct, TemplateVariant } from "@/modules/menu/types";
import { MinimalMenu } from "@/modules/menu/components/templates/minimal";
import { PremiumMenu } from "@/modules/menu/components/templates/premium";
import { FastFoodMenu } from "@/modules/menu/components/templates/fastFood";
import { NaturalMenu } from "@/modules/menu/components/templates/natural";
import type { TemplateProps } from "@/modules/menu/components/templates/shared";
import { parseOrderSettings } from "@/modules/orders/pricing";
import { CartDrawer, ProductOrderModal, useCart } from "@/modules/orders/components/OrderCart";

const TEMPLATE_COMPONENTS: Record<TemplateVariant, (props: TemplateProps) => React.ReactNode> = {
  minimal: MinimalMenu,
  premium: PremiumMenu,
  fast_food: FastFoodMenu,
  natural: NaturalMenu,
};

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
  const style = {
    "--menu-primary": primary,
    "--menu-secondary": secondary,
    "--menu-font": typographyFontStack(branding?.typography),
    fontFamily: "var(--menu-font)",
  } as CSSProperties;
  const orderSettings = useMemo(
    () => parseOrderSettings(data.settings?.menu_options),
    [data.settings?.menu_options],
  );

  const filtered = useMemo(() => filterMenuCategories(data.categories, query), [data.categories, query]);
  const Template = TEMPLATE_COMPONENTS[variant];

  return (
    <div style={style}>
      <Template
        data={data}
        categories={filtered}
        query={query}
        onQueryChange={setQuery}
        onAddProduct={setSelected}
        orderingEnabled={orderSettings.accepting}
      />
      {!orderSettings.accepting && (
        <p className="fixed inset-x-0 bottom-16 z-20 mx-auto w-fit rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
          Pedidos pausados no momento
        </p>
      )}
      {cart.count > 0 && !cartOpen && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed inset-x-4 bottom-20 z-30 mx-auto flex max-w-lg items-center justify-between rounded-full bg-[var(--menu-primary)] px-5 py-3.5 font-semibold text-white shadow-lg"
        >
          <span>
            Ver pedido · {cart.count} {cart.count === 1 ? "item" : "itens"}
            {tableNumber !== null ? ` · Mesa ${tableNumber}` : ""}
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
