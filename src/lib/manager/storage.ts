/**
 * FOOD MANAGER - Storage de imagens de produto (Fase 4).
 * Bucket `product-images` (Fase 1: "buckets por tenant" — implementado
 * como UM bucket com pastas por tenant: `{tenant_id}/{product_id}/...`,
 * porque buckets sao criados no painel/API, não por migration).
 * Upload usa o service_role (server-only) APOS a server action
 * revalidar o manager e a posse do produto. Leitura publica via
 * getPublicUrl (o bucket precisa ser público).
 *
 * PENDENTE (passo ao vivo, não feito aqui): criar o bucket no painel do
 * Supabase (Storage > New bucket > `product-images`, Public) — sem ele o
 * upload falha e a tela mostra a mensagem pedindo a criacao. O SQL de
 * policies esta documentado em docs/fase-4-relatório-abertura.md.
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

/**
 * Upload de logo/banner da identidade (Fase 6). Mesmo bucket público
 * `product-images`, pasta própria por tenant: `{tenant_id}/branding/`.
 * Upload com service_role (server-only) APOS a server action revalidar
 * o manager. Logo/banner sao 2 arquivos fixos por tenant e NAO contam
 * no limite max_images do plano (que conta linhas de product_images).
 */
export async function uploadBrandingImageFile(
  tenantId: string,
  kind: "logo" | "banner",
  file: File,
): Promise<string> {
  const client = createServiceRoleClient();
  const path = `${tenantId}/branding/${kind}-${crypto.randomUUID()}-${sanitizeFileName(file.name)}`;
  const { error } = await client.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
  if (error) {
    throw new Error(`Falha no upload da imagem: ${error.message}`);
  }
  return path;
}

/**
 * Upload de foto do local (Etapa 2): area de servico ou mesa. Mesmo
 * bucket publico `product-images` (ja existe e ja e publico; bucket
 * novo exigiria passo manual no painel sem ganho), pasta propria por
 * tenant: `{tenant_id}/venue/areas|tables/{id}/...`. Nao conta no
 * limite max_images (que conta linhas de product_images), como
 * logo/banner. Upload server-only apos a action validar o manager.
 */
export async function uploadVenueImageFile(
  tenantId: string,
  kind: "areas" | "tables",
  entityId: string,
  file: File,
): Promise<string> {
  const client = createServiceRoleClient();
  const path = `${tenantId}/venue/${kind}/${entityId}/${crypto.randomUUID()}-${sanitizeFileName(file.name)}`;
  const { error } = await client.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
  if (error) {
    throw new Error(`Falha no upload da imagem: ${error.message}`);
  }
  return path;
}
