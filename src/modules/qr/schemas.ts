/**
 * qr - validacao (Fase 7). O tenant_id NUNCA vem do formulario:
 * vem do vinculo do membro na sessao (requireManager). Aqui so
 * validamos o que o restaurante digita: numero/label da mesa e o
 * dominio personalizado solicitado.
 */
import { z } from "zod";

export const tableSchema = z.object({
  number: z
    .number()
    .int("O numero da mesa precisa ser inteiro.")
    .min(1, "O numero da mesa comeca em 1.")
    .max(9999, "O numero da mesa vai ate 9999."),
  label: z
    .string()
    .trim()
    .max(60, "O rotulo da mesa pode ter no maximo 60 caracteres.")
    .optional()
    .transform((v) => (v ? v : null)),
});

export type TableInput = z.infer<typeof tableSchema>;

/**
 * Dominio personalizado solicitado (preparado, NAO ativado - D4):
 * hostname puro, sem protocolo, caminho, porta ou espacos. Recusa
 * subdominios da plataforma e do Pages, que nao sao do restaurante.
 */
const HOSTNAME_RE =
  /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

export const customDomainSchema = z.object({
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => HOSTNAME_RE.test(v), "Informe um dominio valido, ex.: cardapio.meu-restaurante.com.br")
    .refine(
      (v) => !v.endsWith(".katagrowth.com.br") && v !== "katagrowth.com.br" && !v.endsWith(".pages.dev"),
      "Esse dominio e da plataforma. Informe um dominio seu.",
    ),
});

export type CustomDomainInput = z.infer<typeof customDomainSchema>;
