/**
 * menu - helpers puros do FOOD MENU (Fase 5).
 * Sem imports de servidor, banco ou Next: pode ser usado pelo componente
 * cliente (busca/filtros) e pelo servico (carregamento), e testado sem
 * Supabase. As chaves de contatos/links sao as MESMAS que o Manager
 * salva (Fase 4): contacts.whatsapp / contacts.instagram /
 * contacts.address e external_links.delivery_url.
 */
import type { MenuCategoryWithProducts, MenuProduct, TemplateVariant } from "@/modules/menu/types";

const WEEKDAY_KEYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;

/** Normaliza texto para busca: minusculas, sem acento, sem espacos extras. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function productMatchesQuery(product: MenuProduct, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const haystack = normalizeSearchText(`${product.name} ${product.description ?? ""}`);
  return haystack.includes(q);
}

/** Filtra o cardapio carregado pela busca.
 * Categoria sem produto visivel NUNCA aparece como secao vazia no menu
 * do cliente (ex.: Combos recem-criada e ainda sem itens) — estado
 * vazio e assunto do Manager, nao do cardapio publico. */
export function filterMenuCategories(
  categories: MenuCategoryWithProducts[],
  query: string,
): MenuCategoryWithProducts[] {
  const visible = categories.filter((c) => c.products.length > 0);
  if (!normalizeSearchText(query)) return visible;
  return visible
    .map((c) => ({ ...c, products: c.products.filter((p) => productMatchesQuery(p, query)) }))
    .filter((c) => c.products.length > 0);
}

/** WhatsApp salvo em contacts.whatsapp -> link wa.me. Sem DDD, assume
 * Brasil (55). Sem numero valido, null (o botao nao e exibido). */
export function buildWhatsAppUrl(whatsapp: unknown): string | null {
  if (typeof whatsapp !== "string") return null;
  const digits = whatsapp.replace(/\D/g, "");
  if (!digits) return null;
  const withCountry = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${withCountry}`;
}

/** Instagram salvo em contacts.instagram -> link do perfil. Aceita
 * "@usuario" ou URL completa; sem usuario valido, null. */
export function buildInstagramUrl(instagram: unknown): string | null {
  if (typeof instagram !== "string") return null;
  const handle = instagram
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "")
    .trim();
  if (!handle || !/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null;
  return `https://instagram.com/${handle}`;
}

/** Link externo (ex.: external_links.delivery_url): so http(s) valido.
 * Qualquer outro valor e descartado (nunca vira href). */
export function normalizeExternalUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!/^https?:\/\/[^/]+/i.test(trimmed) || trimmed.length > 500) return null;
  return trimmed;
}

export function getContactAddress(contacts: Record<string, unknown> | null | undefined): string | null {
  if (!contacts || typeof contacts.address !== "string") return null;
  const address = contacts.address.trim();
  return address ? address : null;
}

/** Horario de hoje a partir de opening_hours (chaves seg..dom da Fase 4).
 * `now` e injetavel para teste. */
export function todayHours(
  openingHours: Record<string, { open: string; close: string }> | null | undefined,
  now: Date = new Date(),
): { open: string; close: string } | null {
  if (!openingHours) return null;
  return openingHours[WEEKDAY_KEYS[now.getDay()]] ?? null;
}

/** Primeira imagem aprovada por sort_order (a visao ja filtra approved). */
export function pickFirstImage(images: { storage_path: string; sort_order: number }[]): string | null {
  if (images.length === 0) return null;
  const sorted = [...images].sort((a, b) => a.sort_order - b.sort_order);
  return sorted[0].storage_path;
}

/** Cor hexadecimal valida (#rrggbb) para aplicar como cor da marca;
 * qualquer outro valor e ignorado (nunca vira style). */
export function isValidHexColor(value: string | null | undefined): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

/** Variante de template a partir do slug; desconhecido cai em minimal. */
export function templateVariant(slug: string | null | undefined): TemplateVariant {
  if (slug === "premium" || slug === "fast_food" || slug === "natural") return slug;
  return "minimal";
}

/**
 * Tipografia escolhida pelo restaurante (tenant_branding.typography,
 * Fase 6) -> pilha de fontes CSS. Somente os 3 valores validos do
 * backend chegam aqui; qualquer outro valor cai na pilha do sistema
 * (nunca vira CSS arbitrario).
 */
export function typographyFontStack(value: string | null | undefined): string {
  if (value === "serif") return "Georgia, 'Times New Roman', serif";
  if (value === "rounded") return "ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, sans-serif";
  return "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
}
