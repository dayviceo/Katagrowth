import { z } from "zod";
/** analytics - validacao de entrada no backend (Zod). Fase 1, secao 4, camada 2. */
export const tenantIdSchema = z.string().uuid("tenant_id inválido");
export const slugSchema = z.string().min(2).max(63).regex(/^[a-z0-9][a-z0-9-]*$/, "slug inválido");
