/**
 * seo/restaurant — JSON-LD Restaurant/Menu do cardápio público.
 *
 * Somente dados REAIS do MenuData (visões public_menu_*): nome, URL
 * canônica /menu/<slug>, logo/banner, endereço de contacts.address
 * quando cadastrado, horários seg..dom quando válidos e itens com
 * preço de price_cents. Sem avaliação inventada (nada de
 * aggregateRating), sem telefone inventado (o WhatsApp cadastrado não
 * vira "telephone" — não sabemos se é o telefone público da casa) e
 * sem cozinha/reserva presumidas. Campo sem dado real é omitido.
 */
import type { MenuData, MenuSettings } from "@/modules/menu/types";
import { isValidMenuSlug, menuCanonicalUrl } from "@/modules/seo/discovery";

/** Chaves de opening_hours (Fase 4) -> dia da semana schema.org. */
const SCHEMA_DAY_BY_KEY: Record<string, string> = {
  seg: "Monday",
  ter: "Tuesday",
  qua: "Wednesday",
  qui: "Thursday",
  sex: "Friday",
  sab: "Saturday",
  dom: "Sunday",
};
const WEEKDAY_ORDER = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] as const;

/** "8:00"/"08:00" válido -> "08:00"; qualquer outro valor, null. */
function normalizeTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(\d{1,2}):([0-5]\d)$/);
  if (!match) return null;
  const hour = Number(match[1]);
  if (hour > 23) return null;
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

/** Só http(s) de verdade vira imagem no JSON-LD. */
function safeImageUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function openingHoursSpecification(
  openingHours: MenuSettings["opening_hours"] | null | undefined,
): Record<string, unknown>[] {
  const specs: Record<string, unknown>[] = [];
  if (!openingHours || typeof openingHours !== "object") return specs;
  for (const key of WEEKDAY_ORDER) {
    const entry = (openingHours as Record<string, unknown>)[key] as
      | { open?: unknown; close?: unknown }
      | undefined;
    if (!entry || typeof entry !== "object") continue;
    const opens = normalizeTime(entry.open);
    const closes = normalizeTime(entry.close);
    // Horário inválido ou abertura = fechamento não é dado seguro.
    // Fechamento depois da meia-noite (closes < opens, ex.: 18:00–02:00)
    // é real e fica como cadastrado.
    if (!opens || !closes || opens === closes) continue;
    specs.push({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: SCHEMA_DAY_BY_KEY[key],
      opens,
      closes,
    });
  }
  return specs;
}

function menuSections(data: MenuData): Record<string, unknown>[] {
  const sections: Record<string, unknown>[] = [];
  for (const category of data.categories ?? []) {
    const items: Record<string, unknown>[] = [];
    for (const product of category.products ?? []) {
      const name = typeof product.name === "string" ? product.name.trim() : "";
      if (!name) continue;
      const item: Record<string, unknown> = { "@type": "MenuItem", name };
      const description =
        typeof product.description === "string" ? product.description.trim() : "";
      if (description) item.description = description;
      const image = safeImageUrl(product.image_url);
      if (image) item.image = image;
      if (Number.isInteger(product.price_cents) && product.price_cents >= 0) {
        item.offers = {
          "@type": "Offer",
          // String com 2 casas: preço exato, sem erro de float.
          price: (product.price_cents / 100).toFixed(2),
          priceCurrency: "BRL",
          availability: product.is_available
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
        };
      }
      items.push(item);
    }
    if (items.length === 0) continue;
    const sectionName = typeof category.name === "string" ? category.name.trim() : "";
    sections.push({
      "@type": "MenuSection",
      ...(sectionName ? { name: sectionName } : {}),
      hasMenuItem: items,
    });
  }
  return sections;
}

/**
 * JSON-LD do restaurante a partir do cardápio carregado.
 * Null sem nome/slug válidos (a página não injeta script vazio).
 */
export function buildRestaurantJsonLd(
  data: MenuData,
  origin: string,
): Record<string, unknown> | null {
  const name = typeof data.tenant?.name === "string" ? data.tenant.name.trim() : "";
  const slug = data.tenant?.slug;
  if (!name || !isValidMenuSlug(slug)) return null;

  const url = menuCanonicalUrl(origin, slug);
  const logo = safeImageUrl(data.branding?.logo_url);
  const banner = safeImageUrl(data.branding?.banner_url);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name,
    url,
  };
  const image = banner ?? logo;
  if (image) jsonLd.image = image;
  if (logo) jsonLd.logo = logo;

  const address =
    typeof data.settings?.contacts?.address === "string"
      ? data.settings.contacts.address.trim()
      : "";
  if (address) jsonLd.address = address;

  const hours = openingHoursSpecification(data.settings?.opening_hours);
  if (hours.length > 0) jsonLd.openingHoursSpecification = hours;

  const sections = menuSections(data);
  if (sections.length > 0) {
    jsonLd.hasMenu = {
      "@type": "Menu",
      name: `Cardápio de ${name}`,
      url,
      hasMenuSection: sections,
    };
  }
  return jsonLd;
}

/**
 * Serializa para <script type="application/ld+json"> sem brecha de
 * quebra: "</script>" dentro de nome/descrição vira \u003c/script\u003e
 * (JSON continua válido e o parse devolve o texto original).
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
