/**
 * orders/visual-service — Referências Visuais Etapa 4 (server).
 *
 * Carrega de uma vez mesas, áreas e fotos de produto do tenant e monta
 * os OrderVisuals que as telas de operação consultam. Foto é APOIO:
 * cada leitura que falhar vira lista vazia (placeholder honesto na
 * tela) — uma falha de foto nunca trava pedido, balcão ou alerta.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicImageUrl } from "@/lib/manager/storage";
import { listTenantProductImages } from "@/modules/catalog/service";
import { buildOrderVisuals, type OrderVisuals } from "@/modules/orders/order-visual";
import { listServiceAreas, listTables } from "@/modules/qr/service";

export async function loadOrderVisuals(
  client: SupabaseClient,
  tenantId: string,
): Promise<OrderVisuals> {
  const [tables, areas, images] = await Promise.all([
    listTables(client, tenantId).catch(() => []),
    listServiceAreas(client, tenantId).catch(() => []),
    listTenantProductImages(client, tenantId).catch(() => []),
  ]);
  return buildOrderVisuals(tables, areas, images, publicImageUrl);
}
