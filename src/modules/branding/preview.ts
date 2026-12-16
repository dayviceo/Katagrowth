/**
 * branding - lógica pura da prévia de templates (Sprint 3, Parte B).
 * Sem banco, sem Next: a página de Identidade busca os dados reais do
 * tenant (nome, logo, banner, cor e um produto dele) e esta camada só
 * decide (a) qual produto real representa o restaurante na prévia e
 * (b) qual é a estrutura de cada template. Nada aqui inventa produto,
 * foto ou categoria: sem produto cadastrado, a prévia mostra só a
 * marca e a página avisa o dono.
 */
import { templateVariant } from "@/modules/menu/helpers";
import type { TemplateVariant } from "@/modules/menu/types";

/** Produto real do tenant, como a prévia precisa (foto já resolvida). */
export interface TemplatePreviewProduct {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  category_name: string | null;
  /** URL pública da foto real aprovada, ou null = "Sem foto" compacto. */
  image_url: string | null;
}

export interface PreviewProductRow {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price_cents: number;
  is_available: boolean;
  is_featured: boolean;
  sort_order: number;
}

export interface PreviewCategoryRow {
  id: string;
  name: string;
}

export interface PreviewImageRow {
  product_id: string;
  storage_path: string;
  sort_order: number;
}

/**
 * Escolhe o produto que representa o restaurante nas 4 prévias:
 * disponível e em destaque com foto real primeiro; depois disponível
 * com foto; depois disponível; por fim qualquer produto real. Dentro
 * do mesmo nível, vale a ordem do cardápio (sort_order, nome). A foto
 * é a primeira aprovada (menor sort_order) — a mesma regra do menu
 * público. Sem produtos, null (nunca um item fictício).
 */
export function pickPreviewProduct(
  products: PreviewProductRow[],
  categories: PreviewCategoryRow[],
  images: PreviewImageRow[],
  imageUrl: (storagePath: string) => string | null,
): TemplatePreviewProduct | null {
  if (products.length === 0) return null;
  const firstImageByProduct = new Map<string, PreviewImageRow>();
  for (const image of [...images].sort((a, b) => a.sort_order - b.sort_order)) {
    if (!firstImageByProduct.has(image.product_id)) {
      firstImageByProduct.set(image.product_id, image);
    }
  }
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const rank = (p: PreviewProductRow): number => {
    const hasPhoto = firstImageByProduct.has(p.id);
    if (p.is_available && p.is_featured && hasPhoto) return 0;
    if (p.is_available && hasPhoto) return 1;
    if (p.is_available && p.is_featured) return 2;
    if (p.is_available) return 3;
    if (hasPhoto) return 4;
    return 5;
  };
  const chosen = [...products].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.sort_order - b.sort_order ||
      a.name.localeCompare(b.name, "pt-BR"),
  )[0];
  const image = firstImageByProduct.get(chosen.id);
  return {
    id: chosen.id,
    name: chosen.name,
    description: chosen.description,
    price_cents: chosen.price_cents,
    category_name: categoryName.get(chosen.category_id) ?? null,
    image_url: image ? imageUrl(image.storage_path) : null,
  };
}

/**
 * Estrutura de cada template, espelhando o cardápio público real
 * (src/modules/menu/components/templates/*). É o contrato que impede
 * as 4 prévias de virarem barras idênticas: fundo, alinhamento do
 * cabeçalho, forma da logo, estilo da categoria, layout do produto e
 * estilo do botão Pedir diferem de verdade entre os templates.
 */
export interface TemplatePreviewSpec {
  variant: TemplateVariant;
  /** Fundo da miniatura. */
  background: "white" | "dark" | "cream";
  /** Cabeçalho chapado na cor do restaurante (Fast Food). */
  headerBand: boolean;
  headerAlign: "left" | "center";
  /** Nome do restaurante em caixa alta (Fast Food). */
  nameUppercase: boolean;
  logoShape: "circle" | "rounded";
  categoryStyle: "numbered" | "ruled" | "band" | "leaf";
  productLayout: "row" | "card-top-photo" | "card-row";
  buttonStyle: "outline" | "solid";
}

const SPECS: Record<TemplateVariant, TemplatePreviewSpec> = {
  minimal: {
    variant: "minimal",
    background: "white",
    headerBand: false,
    headerAlign: "left",
    nameUppercase: false,
    logoShape: "circle",
    categoryStyle: "numbered",
    productLayout: "row",
    buttonStyle: "outline",
  },
  premium: {
    variant: "premium",
    background: "dark",
    headerBand: false,
    headerAlign: "center",
    nameUppercase: false,
    logoShape: "circle",
    categoryStyle: "ruled",
    productLayout: "card-top-photo",
    buttonStyle: "solid",
  },
  fast_food: {
    variant: "fast_food",
    background: "cream",
    headerBand: true,
    headerAlign: "left",
    nameUppercase: true,
    logoShape: "rounded",
    categoryStyle: "band",
    productLayout: "card-row",
    buttonStyle: "solid",
  },
  natural: {
    variant: "natural",
    background: "cream",
    headerBand: false,
    headerAlign: "center",
    nameUppercase: false,
    logoShape: "circle",
    categoryStyle: "leaf",
    productLayout: "card-top-photo",
    buttonStyle: "solid",
  },
};

/** Spec da prévia pelo slug do template; desconhecido cai em Minimal. */
export function templatePreviewSpec(slug: string | null | undefined): TemplatePreviewSpec {
  return SPECS[templateVariant(slug)];
}

/**
 * Descrições dos templates já gravadas no banco (seed antigo) vieram
 * sem acento. Corrige só as palavras conhecidas dessa cópia da
 * plataforma na exibição, sem migration e sem reescrever texto livre.
 */
const LEGACY_DESCRIPTION_ACCENTS: Array<[RegExp, string]> = [
  [/\bespacamento\b/g, "espaçamento"],
  [/\bEspacamento\b/g, "Espaçamento"],
  [/\brapido\b/g, "rápido"],
  [/\bRapido\b/g, "Rápido"],
  [/\borganico\b/g, "orgânico"],
  [/\bOrganico\b/g, "Orgânico"],
  [/\bpadrao\b/g, "padrão"],
  [/\bPadrao\b/g, "Padrão"],
  [/\bamigavel\b/g, "amigável"],
  [/\bAmigavel\b/g, "Amigável"],
];

export function templateDescriptionPtBr(description: string): string {
  return LEGACY_DESCRIPTION_ACCENTS.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    description,
  );
}
