import { z } from "zod";
import { MEMBER_ROLES } from "@/lib/auth/roles";

/** team - validacao de entrada no backend (Zod). */

export const teamMemberSchema = z.object({
  displayName: z.string().trim().min(2, "Informe o nome do funcionário.").max(80),
  phone: z.string().trim().max(30).optional().default(""),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um e-mail válido do funcionário.")
    .max(160),
  role: z.enum(MEMBER_ROLES as [string, ...string[]]),
});

export const teamMemberEditSchema = z.object({
  memberId: z.string().uuid(),
  displayName: z.string().trim().min(2, "Informe o nome do funcionário.").max(80),
  phone: z.string().trim().max(30).optional().default(""),
  role: z.enum(MEMBER_ROLES as [string, ...string[]]),
});

export const availabilitySchema = z.enum(["available", "busy", "offline"]);

export const operationSettingsSchema = z.object({
  autoAssign: z.boolean(),
  kitchenFlow: z.enum(["manual", "auto"]),
  maxSimultaneous: z.union([z.literal(1), z.literal(2)]),
  acceptTimeoutSeconds: z.number().int().min(15).max(600).default(60),
});

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome.").max(80),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(160),
  password: z.string().min(8, "A senha precisa de pelo menos 8 caracteres.").max(128),
});

/** E-mail normalizado para comparar convite x login (sem espaços/caixa). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
