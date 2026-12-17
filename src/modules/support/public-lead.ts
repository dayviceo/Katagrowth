/**
 * support - lead público da home (Etapa 3, Frente B).
 *
 * Reusa o CRM que já existe no Master: tabela `leads` (migration 0003)
 * com escrita via service_role (política leads_service_role, 0012),
 * pelo mesmo `createLead` das server actions do Master. Nenhuma
 * migration nova: restaurante vira `name`, WhatsApp vira `contact`,
 * `source` marca a origem ("home") e responsável/cidade/plano vão em
 * `next_action`, que a tela Master > Leads já exibe.
 *
 * Honestidade: sucesso só existe depois que o insert retorna a linha
 * gravada. Honeypot preenchido, dado inválido ou erro do banco viram
 * erro claro — nunca sucesso fingido. Pagamento online/assinatura
 * automática ainda não existe (Fase 8): o lead é o caminho de contratar.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createLead } from "./service";

export const publicLeadPlanSchema = z.enum(["start", "grow", "pro", "indeciso"]);
export type PublicLeadPlan = z.infer<typeof publicLeadPlanSchema>;

export const PUBLIC_LEAD_PLAN_LABELS: Record<PublicLeadPlan, string> = {
  start: "Start (R$ 49/mês)",
  grow: "Grow (R$ 99/mês)",
  pro: "Pro (R$ 199/mês)",
  indeciso: "Ainda não sei",
};

/** Só dígitos do telefone; aceita DDD+número (10/11) ou com 55 (12/13). */
export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function isValidWhatsapp(value: string): boolean {
  const digits = phoneDigits(value);
  if (digits.length === 10 || digits.length === 11) return digits[0] !== "0";
  if (digits.length === 12 || digits.length === 13) return digits.startsWith("55");
  return false;
}

export const publicLeadSchema = z.object({
  restaurante: z
    .string()
    .trim()
    .min(2, "Informe o nome do restaurante.")
    .max(120, "Nome do restaurante muito longo (máx. 120 caracteres)."),
  nomeResponsavel: z
    .string()
    .trim()
    .min(2, "Informe o nome do responsável.")
    .max(80, "Nome do responsável muito longo (máx. 80 caracteres)."),
  whatsapp: z
    .string()
    .trim()
    .min(1, "Informe o WhatsApp para a gente chamar.")
    .max(30, "WhatsApp muito longo.")
    .refine(isValidWhatsapp, "WhatsApp inválido: use DDD + número, ex.: (47) 99999-9999."),
  cidade: z
    .string()
    .trim()
    .min(2, "Informe a cidade do restaurante.")
    .max(80, "Cidade muito longa (máx. 80 caracteres)."),
  plano: publicLeadPlanSchema.default("indeciso"),
  // Honeypot anti-spam: campo invisível para humanos; robô que
  // preenche é recusado sem gravar nada.
  site: z.string().max(200).optional().default(""),
});
export type PublicLeadInput = z.infer<typeof publicLeadSchema>;
export type PublicLeadField = "restaurante" | "nomeResponsavel" | "whatsapp" | "cidade" | "plano";

/** Estado devolvido pela server action para o formulário da home. */
export interface PublicLeadFormState {
  status: "idle" | "success" | "error";
  message: string | null;
  fieldErrors: Partial<Record<PublicLeadField, string>>;
}

export const PUBLIC_LEAD_INITIAL_STATE: PublicLeadFormState = {
  status: "idle",
  message: null,
  fieldErrors: {},
};

/** Mapeia o lead da home para a linha da tabela `leads` do Master. */
export function publicLeadToLeadRow(input: PublicLeadInput) {
  const digits = phoneDigits(input.whatsapp);
  const contact = digits.startsWith("55") && digits.length >= 12 ? `+${digits}` : `+55${digits}`;
  const plano = PUBLIC_LEAD_PLAN_LABELS[input.plano];
  return {
    name: input.restaurante,
    contact,
    source: "home",
    stage: "new" as const,
    // next_action tem teto de 200 no createLeadSchema do Master.
    next_action: `Veio da home: falar com ${input.nomeResponsavel} · ${input.cidade} · plano de interesse: ${plano}`.slice(0, 200),
  };
}

export type SubmitPublicLeadResult =
  | { ok: true; leadId: string }
  | { ok: false; reason: "honeypot" | "invalid" | "save"; fieldErrors: Partial<Record<PublicLeadField, string>> };

/**
 * Valida e grava o lead. `ok: true` só depois do insert confirmado
 * pelo banco (createLead lança se o insert falhar).
 */
export async function submitPublicLead(
  client: SupabaseClient,
  input: unknown,
): Promise<SubmitPublicLeadResult> {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (typeof raw.site === "string" && raw.site.trim() !== "") {
    return { ok: false, reason: "honeypot", fieldErrors: {} };
  }
  const parsed = publicLeadSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<PublicLeadField, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as PublicLeadField | undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { ok: false, reason: "invalid", fieldErrors };
  }
  try {
    const lead = await createLead(client, publicLeadToLeadRow(parsed.data));
    return { ok: true, leadId: lead.id };
  } catch {
    return { ok: false, reason: "save", fieldErrors: {} };
  }
}

/**
 * Limite simples anti-spam (janela deslizante). O estado fica na
 * memória do isolate edge — é uma barreira básica contra robô, não
 * um rate-limit distribuído; o honeypot e a validação completam.
 */
export function registerAttempt(
  attempts: number[],
  now: number,
  limit = 8,
  windowMs = 10 * 60 * 1000,
): { allowed: boolean; attempts: number[] } {
  const recent = attempts.filter((t) => now - t < windowMs);
  if (recent.length >= limit) return { allowed: false, attempts: recent };
  return { allowed: true, attempts: [...recent, now] };
}
