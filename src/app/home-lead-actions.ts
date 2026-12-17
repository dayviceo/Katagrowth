"use server";

/**
 * Lead público da home (Etapa 3, Frente B): grava na tabela `leads`
 * do Master reusando o padrão existente — service_role no servidor
 * (política leads_service_role, migration 0012; chave já configurada
 * em produção) + createLead validado com Zod.
 *
 * Sem pagamento online (Fase 8 pendente): contratar hoje é deixar o
 * contato, conversar e combinar implantação e cobrança. Sucesso só é
 * devolvido depois do insert confirmado; qualquer falha vira erro
 * claro no formulário, nunca sucesso fingido.
 */
import { headers } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/server";
import {
  registerAttempt,
  submitPublicLead,
  type PublicLeadFormState,
} from "@/modules/support/public-lead";

/** Tentativas por IP (memória do isolate edge; barreira básica). */
const attemptsByIp = new Map<string, number[]>();

function clientIp(): string {
  const h = headers();
  return (
    h.get("cf-connecting-ip") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "sem-ip"
  );
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function submitHomeLeadAction(
  _prevState: PublicLeadFormState,
  formData: FormData,
): Promise<PublicLeadFormState> {
  const ip = clientIp();
  const gate = registerAttempt(attemptsByIp.get(ip) ?? [], Date.now());
  attemptsByIp.set(ip, gate.attempts);
  if (!gate.allowed) {
    return {
      status: "error",
      message: "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.",
      fieldErrors: {},
    };
  }

  let result;
  try {
    result = await submitPublicLead(createServiceRoleClient(), {
      restaurante: field(formData, "restaurante"),
      nomeResponsavel: field(formData, "nomeResponsavel"),
      whatsapp: field(formData, "whatsapp"),
      cidade: field(formData, "cidade"),
      plano: field(formData, "plano") || "indeciso",
      site: field(formData, "site"),
    });
  } catch {
    // Service role ausente/mal configurada: erro honesto, sem fingir.
    return {
      status: "error",
      message: "Não conseguimos registrar seu contato agora. Tente de novo em instantes.",
      fieldErrors: {},
    };
  }

  if (result.ok) {
    return {
      status: "success",
      message:
        "Recebido! Registramos seu interesse e vamos te chamar no WhatsApp informado para conversar sobre a implantação e combinar a cobrança.",
      fieldErrors: {},
    };
  }
  if (result.reason === "invalid") {
    return {
      status: "error",
      message: "Confira os campos destacados e envie de novo.",
      fieldErrors: result.fieldErrors,
    };
  }
  // honeypot ou falha ao gravar: genérico, sem revelar o anti-spam.
  return {
    status: "error",
    message: "Não conseguimos registrar seu contato agora. Confira os dados e tente de novo.",
    fieldErrors: {},
  };
}
