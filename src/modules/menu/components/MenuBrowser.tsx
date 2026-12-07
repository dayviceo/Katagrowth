"use client";

/**
 * FOOD MENU - navegador do cardapio (Fase 6, componente cliente).
 * Delega a renderizacao ao template escolhido pelo restaurante
 * (minimal, premium, fast_food ou natural — ver
 * src/modules/menu/components/templates/). A busca em texto continua
 * filtrando o cardapio JA carregado (nome + descricao), sem nenhuma
 * requisicao nova e sem resultado inventado. A identidade (cores e
 * tipografia) vem da visao public_menu_branding e so vira estilo
 * quando valida: cor #rrggbb, tipografia de um dos 3 valores fechados.
 * Produto indisponivel aparece esmaecido em todos os templates, sem
 * acao de pedido. NAO ha botao de pedido/carrinho aqui: o pedido
 * online chega na Fase 9. Os unicos botoes sao os contatos que o
 * restaurante realmente configurou (WhatsApp, Instagram, delivery);
 * sem link configurado, sem botao.
 */
import { useMemo, useState, type CSSProperties } from "react";
import { filterMenuCategories, isValidHexColor, templateVariant, typographyFontStack } from "@/modules/menu/helpers";
import type { MenuData, TemplateVariant } from "@/modules/menu/types";
import { MinimalMenu } from "@/modules/menu/components/templates/minimal";
import { PremiumMenu } from "@/modules/menu/components/templates/premium";
import { FastFoodMenu } from "@/modules/menu/components/templates/fastFood";
import { NaturalMenu } from "@/modules/menu/components/templates/natural";
import type { TemplateProps } from "@/modules/menu/components/templates/shared";

const TEMPLATE_COMPONENTS: Record<TemplateVariant, (props: TemplateProps) => React.ReactNode> = {
  minimal: MinimalMenu,
  premium: PremiumMenu,
  fast_food: FastFoodMenu,
  natural: NaturalMenu,
};

export function MenuBrowser({ data }: { data: MenuData }) {
  const [query, setQuery] = useState("");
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

  const filtered = useMemo(() => filterMenuCategories(data.categories, query), [data.categories, query]);
  const Template = TEMPLATE_COMPONENTS[variant];

  return (
    <div style={style}>
      <Template data={data} categories={filtered} query={query} onQueryChange={setQuery} />
    </div>
  );
}
