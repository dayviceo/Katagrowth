/** Eventos internos (Fase 1, Apendice B). Gravados em domain_events desde a
 * Fase 3; envio ao Make so na Fase 10. Nenhum envio acontece na Fase 2. */
export type DomainEventType =
  | "novo_lead" | "novo_cliente" | "pagamento_confirmado" | "briefing_enviado"
  | "personalizacao_concluida" | "previa_aprovada" | "site_publicado" | "novo_pedido"
  | "pagamento_atrasado" | "cancelamento" | "erro_operacional";

export interface DomainEventInput {
  type: DomainEventType;
  tenant_id?: string | null;
  payload: Record<string, unknown>;
}
