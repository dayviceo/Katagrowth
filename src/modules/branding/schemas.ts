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

