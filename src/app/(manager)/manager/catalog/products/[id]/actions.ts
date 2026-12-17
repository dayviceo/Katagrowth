"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { countTenantRows, getTenantPlanLimits, limitReachedMessage } from "@/lib/manager/limits";
import { uploadProductImageFile } from "@/lib/manager/storage";
import { formText, requireCatalogWriter } from "@/lib/manager/forms";
import {
  createProductImage,
  deleteProductImage,
  getProduct,
  linkAddonGroupToProduct,
  setProductImageApproved,
  unlinkAddonGroupFromProduct,
} from "@/modules/catalog/service";

/** Upload de imagem do produto (Storage). Exige bucket `product-images` criado. */
export async function uploadProductImageAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const productId = formText(formData, "product_id");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect(`/manager/catalog/products/${productId}?error=file`);
  }
  if (!file.type.startsWith("image/")) {
    redirect(`/manager/catalog/products/${productId}?error=filetype`);
  }
  if (file.size > 5 * 1024 * 1024) {
    redirect(`/manager/catalog/products/${productId}?error=filesize`);
  }
  const plan = await getTenantPlanLimits(client, manager.tenant);
  const current = await countTenantRows(client, "product_images", manager.tenantId);
  if (current >= plan.limits.max_images) {
    redirect(
      `/manager/catalog/products/${productId}?error=${encodeURIComponent(limitReachedMessage("imagens", plan.limits.max_images, plan.planName))}`,
    );
  }
  try {
    const product = await getProduct(client, manager.tenantId, productId);
    if (!product) redirect(`/manager/catalog/products/${productId}?error=save`);
    const storagePath = await uploadProductImageFile(manager.tenantId, productId, file);
    await createProductImage(client, {
      tenant_id: manager.tenantId,
      product_id: productId,
      storage_path: storagePath,
      sort_order: 0,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "save";
    if (message.includes("Bucket not found") || message.includes("bucket")) {
      redirect(`/manager/catalog/products/${productId}?error=upload`);
    }
    redirect(`/manager/catalog/products/${productId}?error=save`);
  }
  revalidatePath(`/manager/catalog/products/${productId}`);
  redirect(`/manager/catalog/products/${productId}`);
}

export async function deleteProductImageAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const productId = formText(formData, "product_id");
  try {
    await deleteProductImage(client, manager.tenantId, formText(formData, "id"));
  } catch {
    redirect(`/manager/catalog/products/${productId}?error=save`);
  }
  revalidatePath(`/manager/catalog/products/${productId}`);
  redirect(`/manager/catalog/products/${productId}`);
}

export async function linkAddonGroupAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const productId = formText(formData, "product_id");
  try {
    await linkAddonGroupToProduct(client, {
      tenant_id: manager.tenantId,
      product_id: productId,
      group_id: formText(formData, "group_id"),
    });
  } catch {
    redirect(`/manager/catalog/products/${productId}?error=save`);
  }
  revalidatePath(`/manager/catalog/products/${productId}`);
  redirect(`/manager/catalog/products/${productId}`);
}

export async function unlinkAddonGroupAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const productId = formText(formData, "product_id");
  try {
    await unlinkAddonGroupFromProduct(client, manager.tenantId, productId, formText(formData, "group_id"));
  } catch {
    redirect(`/manager/catalog/products/${productId}?error=save`);
  }
  revalidatePath(`/manager/catalog/products/${productId}`);
  redirect(`/manager/catalog/products/${productId}`);
}

/** Mostra/oculta a foto no cardapio publico (Etapa 2, editavel). */
export async function setProductImageApprovedAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const productId = formText(formData, "product_id");
  try {
    const product = await getProduct(client, manager.tenantId, productId);
    if (!product) redirect(`/manager/catalog/products/${productId}?error=save`);
    await setProductImageApproved(
      client,
      manager.tenantId,
      formText(formData, "id"),
      formText(formData, "approved") === "1",
    );
  } catch {
    redirect(`/manager/catalog/products/${productId}?error=save`);
  }
  revalidatePath(`/manager/catalog/products/${productId}`);
  revalidatePath("/manager/catalog");
  redirect(`/manager/catalog/products/${productId}`);
}
