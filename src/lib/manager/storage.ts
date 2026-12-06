/**
 * FOOD MANAGER - Storage de imagens de produto (Fase 4).
 * Bucket `product-images` (Fase 1: "buckets por tenant" — implementado
 * como UM bucket com pastas por tenant: `{tenant_id}/{product_id}/...`,
 * porque buckets sao criados no painel/API, nao por migration).
 * Upload usa o service_role (server-only) APOS a server action
 * revalidar o manager e a posse do produto. Leitura publica via
 * getPublicUrl (o bucket precisa ser publico).
 *
 * PENDENTE (passo ao vivo, nao feito aqui): criar o bucket no painel do
 * Supabase (Storage > New bucket > `product-images`, Public) — sem ele o
 * upload falha e a tela mostra a mensagem pedindo a criacao. O SQL de
 * policies esta documentado em docs/fase-4-relatorio-abertura.md.
 */
import { createServiceRoleClient } from "@/lib/supabase/server";

export const PRODUCT_IMAGES_BUCKET = "product-images";

function sanitizeFileName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(0, 80);
}

export async function uploadProductImageFile(
  tenantId: string,
  productId: string,
  file: File,
): Promise<string> {
  const client = createServiceRoleClient();
  const path = `${tenantId}/${productId}/${crypto.randomUUID()}-${sanitizeFileName(file.name)}`;
  const { error } = await client.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
  if (error) {
    throw new Error(`Falha no upload da imagem: ${error.message}`);
  }
  return path;
}

export function publicImageUrl(storagePath: string): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return "";
  return `${url}/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/${storagePath}`;
}
