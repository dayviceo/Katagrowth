/**
 * menu - helpers puros do FOOD MENU (Fase 5).
 * Sem imports de servidor, banco ou Next: pode ser usado pelo componente
 * cliente (busca/filtros) e pelo serviço (carregamento), e testado sem
 * Supabase. As chaves de contatos/links sao as MESMAS que o Manager
 * salva (Fase 4): contacts.whatsapp / contacts.instagram /
 * contacts.address e external_links.delivery_url.
 */
import type { MenuCategoryWithProducts, MenuProduct, TemplateVariant } from "@/modules/menu/types";
import { minutesInAppTimeZone, weekdayInAppTimeZone } from "@/lib/format";

const WEEKDAY_KEYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;

/** Normaliza texto para busca: minusculas, sem acento, sem espaços extras. */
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

/** Filtra o cardápio carregado pela busca.
 * Categoria sem produto visível NUNCA aparece como secao vazia no menu
 * do cliente (ex.: Combos recem-criada e ainda sem itens) — estado
 * vazio e assunto do Manager, não do cardápio público. */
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
 * Brasil (55). Sem número válido, null (o botão não é exibido). */
export function buildWhatsAppUrl(whatsapp: unknown): string | null {
  if (typeof whatsapp !== "string") return null;
  const digits = whatsapp.replace(/\D/g, "");
  if (!digits) return null;
  const withCountry = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${withCountry}`;
}

/** Instagram salvo em contacts.instagram -> link do perfil. Aceita
 * "@usuário" ou URL completa; sem usuário válido, null. */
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

/** Link externo (ex.: external_links.delivery_url): só http(s) válido.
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
 * "Hoje" e o dia no fuso do app (America/Sao_Paulo). `now` injetavel p/ teste. */
export function todayHours(
  openingHours: Record<string, { open: string; close: string }> | null | undefined,
  now: Date = new Date(),
): { open: string; close: string } | null {
  if (!openingHours) return null;
  return openingHours[WEEKDAY_KEYS[weekdayInAppTimeZone(now)]] ?? null;
}

/**
 * Status de funcionamento do restaurante (cabeçalho estilo iFood,
 * etapa 1 das referências visuais): derivado SOMENTE do horário
 * cadastrado (opening_hours, chaves seg..dom) no fuso do app.
 * Sem horário de hoje cadastrado -> "unknown" e o cabeçalho não
 * mostra selo nenhum (nunca inventar aberto/fechado).
 * Fechamento depois da meia-noite (close <= open, ex.: 18:00–02:00)
 * conta como aberto na virada, inclusive pela entrada de ontem.
 */
export interface RestaurantOpenStatus {
  state: "open" | "closed" | "unknown";
  /** Horário de hoje cadastrado, quando existe. */
  today: { open: string; close: string } | null;
  /** "Fecha às 23:00" / "Abre às 18:00" — null sem dado seguro. */
  detail: string | null;
}

function parseHourMinute(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function validDayHours(
  entry: { open: string; close: string } | undefined,
): { open: string; close: string; openMin: number; closeMin: number } | null {
  if (!entry) return null;
  const openMin = parseHourMinute(entry.open);
  const closeMin = parseHourMinute(entry.close);
  if (openMin === null || closeMin === null || openMin === closeMin) return null;
  return { open: entry.open.trim(), close: entry.close.trim(), openMin, closeMin };
}

export function restaurantOpenStatus(
  openingHours: Record<string, { open: string; close: string }> | null | undefined,
  now: Date = new Date(),
): RestaurantOpenStatus {
  if (!openingHours) return { state: "unknown", today: null, detail: null };
  const weekday = weekdayInAppTimeZone(now);
  const minutes = minutesInAppTimeZone(now);
  const today = validDayHours(openingHours[WEEKDAY_KEYS[weekday]]);
  const yesterday = validDayHours(openingHours[WEEKDAY_KEYS[(weekday + 6) % 7]]);

  // Virada da noite de ontem: abriu ontem e fecha hoje de madrugada.
  if (yesterday && yesterday.closeMin < yesterday.openMin && minutes < yesterday.closeMin) {
    return {
      state: "open",
      today: today ? { open: today.open, close: today.close } : null,
      detail: `Fecha às ${yesterday.close}`,
    };
  }
  if (!today) return { state: "unknown", today: null, detail: null };
  const todayLabel = { open: today.open, close: today.close };
  const overnight = today.closeMin < today.openMin;
  const isOpen = overnight
    ? minutes >= today.openMin || minutes < today.closeMin
    : minutes >= today.openMin && minutes < today.closeMin;
  if (isOpen) return { state: "open", today: todayLabel, detail: `Fecha às ${today.close}` };
  return {
    state: "closed",
    today: todayLabel,
    detail: minutes < today.openMin ? `Abre às ${today.open}` : null,
  };
}

/** Primeira imagem aprovada por sort_order (a visao já filtra approved). */
export function pickFirstImage(images: { storage_path: string; sort_order: number }[]): string | null {
  if (images.length === 0) return null;
  const sorted = [...images].sort((a, b) => a.sort_order - b.sort_order);
  return sorted[0].storage_path;
}

/** Cor hexadecimal válida (#rrggbb) para aplicar como cor da marca;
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
 * Área "Sem foto" do produto sem imagem aprovada: sempre COMPACTA
 * (altura contida, no máximo 80px), nos 4 templates e em lista/grade.
 * Produto sem foto não pode dominar a tela do celular nem empurrar o
 * cardápio — quem manda é nome, descrição e preço. A foto real, quando
 * existe, continua no tamanho cheio de cada template.
 */
export function emptyPhotoClass(variant: TemplateVariant, viewMode: "list" | "grid"): string {
  if (viewMode === "grid") {
    if (variant === "minimal") return "h-12 w-full rounded-2xl";
    if (variant === "natural") return "h-12 w-full rounded-xl";
    return "h-12 w-full";
  }
  switch (variant) {
    case "minimal":
      return "h-16 w-16 shrink-0 rounded-2xl";
    case "fast_food":
      return "h-20 w-20 shrink-0";
    case "natural":
      return "h-16 w-full rounded-xl";
    case "premium":
      return "h-16 w-full";
  }
}

/**
 * Crédito da plataforma no cardápio público: só discreto no rodapé.
 * Quem aparece em destaque é o restaurante (nome, logo e banner
 * dele); "KataGrowth" nunca compete com a marca do cliente.
 */
export const MENU_PLATFORM_CREDIT = "Cardápio por KataGrowth";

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

/* ------------------------------------------------------------------ */
/* Contraste da cor do restaurante (WCAG AA)                           */
/* A cor escolhida pelo restaurante pode ser clara demais para texto   */
/* branco ou para texto sobre branco. Derivamos variantes legíveis:   */
/* - strong: escurecida até ≥4.5:1 sobre branco (texto e botão com     */
/*   texto branco usam esta);                                          */
/* - onDark: clareada até ≥4.5:1 sobre o fundo escuro do Premium;      */
/* - onPrimary: branco ou tinta escura, o que contrastar mais com a    */
/*   cor original (para fundos chapados na cor original).              */
/* A cor original continua só em detalhe decorativo (anel, filete).    */
/* ------------------------------------------------------------------ */

type Rgb = { r: number; g: number; b: number };

function hexToRgb(hex: string): Rgb {
  const value = hex.trim().replace(/^#/, "");
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const part = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Luminância relativa WCAG de uma cor #rrggbb. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (n: number) => {
    const s = n / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Razão de contraste WCAG entre duas cores #rrggbb (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

function mixToward(hex: string, target: Rgb, amount: number): string {
  const c = hexToRgb(hex);
  return rgbToHex({
    r: c.r + (target.r - c.r) * amount,
    g: c.g + (target.g - c.g) * amount,
    b: c.b + (target.b - c.b) * amount,
  });
}

/**
 * Ajusta a cor em direção ao preto (ou ao branco) até atingir o
 * contraste mínimo contra `background`. Se já atinge, devolve a cor
 * original intacta — restaurante com cor escura não muda nada.
 */
export function adjustForContrast(hex: string, background: string, minRatio = 4.5): string {
  if (!isValidHexColor(hex)) return hex;
  if (contrastRatio(hex, background) >= minRatio) return hex;
  const towardBlack = relativeLuminance(background) > 0.18;
  const target: Rgb = towardBlack ? { r: 0, g: 0, b: 0 } : { r: 255, g: 255, b: 255 };
  for (let step = 1; step <= 50; step += 1) {
    const candidate = mixToward(hex, target, step / 50);
    if (contrastRatio(candidate, background) >= minRatio) return candidate;
  }
  return rgbToHex(target);
}

/** Fundo escuro do template Premium (ink-950). */
export const MENU_DARK_BACKGROUND = "#0e1511";

/**
 * Variáveis CSS do cardápio derivadas da cor do restaurante, todas
 * com contraste WCAG AA garantido para o uso indicado.
 */
export function menuColorVars(primary: string): Record<string, string> {
  const safe = isValidHexColor(primary) ? primary : "#292524";
  return {
    "--menu-primary": safe,
    // Texto sobre branco e fundo de botão com texto branco.
    // 4.7 (não 4.5) para sobrar margem sobre fundos levemente
    // tingidos da própria cor (pílulas e cartões selecionados).
    "--menu-primary-strong": adjustForContrast(safe, "#ffffff", 4.7),
    // Texto sobre o fundo escuro (Premium).
    "--menu-primary-on-dark": adjustForContrast(safe, MENU_DARK_BACKGROUND, 4.7),
    // Texto sobre fundo chapado na cor original: o melhor dos dois
    // (o pior caso dessa escolha ainda fica ≈4.5:1).
    "--menu-on-primary":
      contrastRatio(safe, "#ffffff") >= contrastRatio(safe, "#000000") ? "#ffffff" : "#000000",
  };
}
