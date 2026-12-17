/**
 * orders/kitchen-visual — Referências Visuais Etapa 3 (v0.30.0).
 *
 * Monta, por produto, o material visual que a cozinha usa: foto real
 * (primeira foto ativa do produto — aprovada no cardápio tem
 * preferência; foto oculta do cliente ainda serve de referência
 * interna), descrição/ingredientes e montagem passo a passo na ordem
 * cadastrada na Etapa 2. Módulo PURO: a página busca os dados e os
 * testes exercitam o agrupamento sem banco. Produto sem foto/montagem
 * gera estado honesto (null/lista vazia) — nunca foto falsa.
 */
import type { Product, ProductAssemblyStep, ProductImage } from "@/modules/catalog/types";

export interface KitchenAssemblyStep {
  title: string;
  instruction: string | null;
}

export interface KitchenProductVisual {
  photoUrl: string | null;
  description: string | null;
  steps: KitchenAssemblyStep[];
}

export const EMPTY_KITCHEN_VISUAL: KitchenProductVisual = {
  photoUrl: null,
  description: null,
  steps: [],
};

export function buildKitchenVisuals(
  products: Pick<Product, "id" | "description">[],
  images: Pick<ProductImage, "product_id" | "storage_path" | "approved" | "sort_order">[],
  steps: Pick<ProductAssemblyStep, "product_id" | "title" | "instruction" | "sort_order">[],
  urlFor: (storagePath: string) => string,
): Map<string, KitchenProductVisual> {
  const visuals = new Map<string, KitchenProductVisual>();
  const ensure = (productId: string): KitchenProductVisual => {
    let visual = visuals.get(productId);
    if (!visual) {
      visual = { photoUrl: null, description: null, steps: [] };
      visuals.set(productId, visual);
    }
    return visual;
  };

  for (const product of products) {
    ensure(product.id).description = product.description?.trim() || null;
  }

  // Foto: aprovada primeiro, depois a ordem cadastrada. Só a primeira
  // vira referência da cozinha (miniatura leve, sem galeria no KDS).
  const sortedImages = [...images].sort(
    (a, b) =>
      Number(b.approved) - Number(a.approved) || a.sort_order - b.sort_order,
  );
  for (const image of sortedImages) {
    const visual = ensure(image.product_id);
    if (!visual.photoUrl) {
      const url = urlFor(image.storage_path);
      visual.photoUrl = url || null;
    }
  }

  const sortedSteps = [...steps].sort((a, b) => a.sort_order - b.sort_order);
  for (const step of sortedSteps) {
    ensure(step.product_id).steps.push({
      title: step.title,
      instruction: step.instruction?.trim() || null,
    });
  }

  return visuals;
}
