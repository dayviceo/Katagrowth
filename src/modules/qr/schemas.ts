/**
 * qr - validacao (Fase 7). O tenant_id NUNCA vem do formulario:
 * vem do vinculo do membro na sessão (requireManager). Aqui só
 * validamos o que o restaurante digita: número/label da mesa e o
 * domínio personalizado solicitado.
 */
import { z } from "zod";

export const tableSchema = z.object({
  number: z
    .number()
    .int("O número da mesa precisa ser inteiro.")
    .min(1, "O número da mesa começa em 1.")
    .max(9999, "O número da mesa vai até 9999."),
  label: z
    .string()
    .trim()
    .max(60, "O rotulo da mesa pode ter no máximo 60 caracteres.")
    .optional()
    .transform((v) => (v ? v : null)),
});

export type TableInput = z.infer<typeof tableSchema>;

/**
 * Dominio personalizado solicitado (preparado, NAO ativado - D4):
 * hostname puro, sem protocolo, caminho, porta ou espaços. Recusa
 * subdominios da plataforma e do Pages, que não sao do restaurante.
 */
const HOSTNAME_RE =
  /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

export const customDomainSchema = z.object({
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => HOSTNAME_RE.test(v), "Informe um domínio válido, ex.: cardápio.meu-restaurante.com.br")
    .refine(
      (v) => !v.endsWith(".katagrowth.com.br") && v !== "katagrowth.com.br" && !v.endsWith(".pages.dev"),
      "Esse domínio e da plataforma. Informe um domínio seu.",
    ),
});

export type CustomDomainInput = z.infer<typeof customDomainSchema>;
