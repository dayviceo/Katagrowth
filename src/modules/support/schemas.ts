import { z } from "zod";
/** support - validacao de entrada no backend (Zod). Fase 1, secao 4, camada 2. */
export const tenantIdSchema = z.string().uuid("tenant_id invalido");
export const slugSchema = z.string().min(2).max(63).regex(/^[a-z0-9][a-z0-9-]*$/, "slug invalido");

/** Estagios do CRM de leads (coluna leads.stage e text, sem enum no banco). */
export const leadStageSchema = z.enum(["new", "contacted", "qualified", "proposal", "won", "lost"]);
export type LeadStage = z.infer<typeof leadStageSchema>;

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  new: "Novo",
  contacted: "Contatado",
  qualified: "Qualificado",
  proposal: "Proposta enviada",
  won: "Ganho",
  lost: "Perdido",
};

export const createLeadSchema = z.object({
  name: z.string().min(2).max(120),
  contact: z.string().min(3).max(160),
  source: z.string().max(80).optional().nullable(),
  stage: leadStageSchema.default("new"),
  next_action: z.string().max(200).optional().nullable(),
});

export const updateLeadSchema = z.object({
  id: z.string().uuid("lead invalido"),
  stage: leadStageSchema,
  next_action: z.string().max(200).optional().nullable(),
});

/** Chamado de suporte do restaurante (support_tickets, 0003). */
export const createTicketSchema = z.object({
  tenant_id: tenantIdSchema,
  subject: z.string().min(3).max(160),
  message: z.string().min(3).max(2000),
});
export type CreateTicketInput = z.infer<typeof createTicketSchema>;
