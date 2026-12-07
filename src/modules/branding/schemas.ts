import { z } from "zod";
/** branding - validacao de entrada no backend (Zod). Fase 1, secao 4, camada 2. */
export const tenantIdSchema = z.string().uuid("tenant_id invalido");
export const slugSchema = z.string().min(2).max(63).regex(/^[a-z0-9][a-z0-9-]*$/, "slug invalido");

/** Horarios de funcionamento (tenant_settings.opening_hours, jsonb). */
export const WEEKDAYS = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  seg: "Segunda",
  ter: "Terca",
  qua: "Quarta",
  qui: "Quinta",
  sex: "Sexta",
  sab: "Sabado",
  dom: "Domingo",
};

const dayHoursSchema = z.object({
  open: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "hora invalida (HH:MM)"),
  close: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "hora invalida (HH:MM)"),
});

export const openingHoursSchema = z.record(z.enum(WEEKDAYS), dayHoursSchema).default({});

/** Tipografia da identidade (tenant_branding.typography, Fase 6).
 * Valores fechados: qualquer outro valor e rejeitado no backend e
 * cai na pilha do sistema no Menu (nunca vira CSS arbitrario). */
export const TYPOGRAPHY_OPTIONS = ["system", "serif", "rounded"] as const;
export type TypographyOption = (typeof TYPOGRAPHY_OPTIONS)[number];
export const TYPOGRAPHY_LABELS: Record<TypographyOption, string> = {
  system: "Padrao do sistema",
  serif: "Serifada (elegante)",
  rounded: "Arredondada (amigavel)",
};
export const typographySchema = z.enum(TYPOGRAPHY_OPTIONS);

/** Cor hexadecimal #rrggbb (ou null = sem cor definida). */
export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "cor invalida (use #rrggbb, ex.: #C2410C)")
  .nullable();

/** Identidade visual do restaurante (tenant_branding, 0004, Fase 6).
 * template_id precisa existir e estar ativo (a acao confere no banco);
 * cores sao #rrggbb ou null; tipografia e um dos 3 valores fechados.
 * logo_path/banner_path sao definidos pelo upload (server action), nao
 * pelo formulario de identidade — por isso nao entram neste schema. */
export const tenantBrandingSchema = z.object({
  tenant_id: tenantIdSchema,
  template_id: z.string().uuid("template invalido").nullable(),
  primary_color: hexColorSchema,
  secondary_color: hexColorSchema,
  typography: typographySchema,
});
export type TenantBrandingInput = z.infer<typeof tenantBrandingSchema>;

/** Configuracoes do restaurante (tenant_settings, 0004). Colunas reais:
 * opening_hours, external_links, contacts, menu_options (todos jsonb). */
export const tenantSettingsSchema = z.object({
  tenant_id: tenantIdSchema,
  opening_hours: openingHoursSchema,
  external_links: z.object({
    delivery_url: z.string().max(300).optional().nullable(),
  }).default({}),
  contacts: z.object({
    whatsapp: z.string().max(40).optional().nullable(),
    instagram: z.string().max(80).optional().nullable(),
    address: z.string().max(300).optional().nullable(),
  }).default({}),
  menu_options: z.record(z.unknown()).default({}),
});
export type TenantSettingsInput = z.infer<typeof tenantSettingsSchema>;

