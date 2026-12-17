"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { countTenantRows, getTenantPlanLimits, limitReachedMessage } from "@/lib/manager/limits";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formCheckbox, formInt, formText, parsePriceBRL, requireCatalogWriter } from "@/lib/manager/forms";
import {
  createCategory,
  createProduct,
  createProductImage,
  deleteCategory,
  deleteProduct,
  getProduct,
  restoreCategory,
  syncAssemblySteps,
  updateCategory,
  updateProduct,
} from "@/modules/catalog/service";
import { parseAssemblySteps } from "@/modules/catalog/assembly";
import { optionalImageFile } from "@/lib/manager/image-file";
import { uploadProductImageFile } from "@/lib/manager/storage";

/** Etapas de montagem do formulario (campos repetidos, na ordem). */
function assemblyFromForm(formData: FormData) {
  const texts = (name: string) =>
    formData.getAll(name).map((v) => (typeof v === "string" ? v : ""));
  return parseAssemblySteps(
    texts("assembly_id"),
    texts("assembly_title"),
    texts("assembly_instruction"),
  );
}

/* ---------------- categorias ---------------- */

export async function createCategoryAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const plan = await getTenantPlanLimits(client, manager.tenant);
  const current = await countTenantRows(client, "categories", manager.tenantId);
  if (current >= plan.limits.max_categories) {
    redirect(`/manager/catalog?error=${encodeURIComponent(limitReachedMessage("categorias", plan.limits.max_categories, plan.planName))}`);
  }
  try {
    const category = await createCategory(client, {
      tenant_id: manager.tenantId,
      name: formText(formData, "name"),
      sort_order: formInt(formData, "sort_order"),
      is_active: formCheckbox(formData, "is_active"),
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "category.create",
      entity: "categories",
      entityId: category.id,
      after: { name: category.name },
    });
  } catch {
    redirect("/manager/catalog?error=save");
  }
  revalidatePath("/manager/catalog");
  redirect("/manager/catalog");
}

export async function updateCategoryAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  try {
    await updateCategory(client, {
      id: formText(formData, "id"),
      tenant_id: manager.tenantId,
      name: formText(formData, "name"),
      sort_order: formInt(formData, "sort_order"),
      is_active: formCheckbox(formData, "is_active"),
    });
  } catch {
    redirect("/manager/catalog?error=save");
  }
  revalidatePath("/manager/catalog");
  redirect("/manager/catalog");
}

export async function deleteCategoryAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  try {
    await deleteCategory(client, manager.tenantId, formText(formData, "id"));
  } catch {
    redirect("/manager/catalog?error=has_products");
  }
  revalidatePath("/manager/catalog");
  redirect("/manager/catalog");
}

export async function restoreCategoryAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  try {
    await restoreCategory(client, manager.tenantId, formText(formData, "id"));
  } catch {
    redirect("/manager/catalog?error=save");
  }
  revalidatePath("/manager/catalog");
  redirect("/manager/catalog");
}

/* ---------------- produtos ---------------- */

export async function createProductAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const plan = await getTenantPlanLimits(client, manager.tenant);
  const current = await countTenantRows(client, "products", manager.tenantId);
  if (current >= plan.limits.max_products) {
    redirect(`/manager/catalog?error=${encodeURIComponent(limitReachedMessage("produtos", plan.limits.max_products, plan.planName))}`);
  }
  const priceCents = parsePriceBRL(formData.get("price"));
  if (priceCents === null) {
    redirect("/manager/catalog?error=price");
  }
  const costRaw = formText(formData, "cost");
  const costCents = costRaw === "" ? null : parsePriceBRL(costRaw);
  if (costRaw !== "" && costCents === null) {
    redirect("/manager/catalog?error=price");
  }
  // Montagem (Etapa 2): valida ANTES de criar, para nao nascer produto
  // sem as etapas que a pessoa digitou.
  const assemblyPresent = formData.get("assembly_present") === "1";
  const assembly = assemblyPresent
    ? assemblyFromForm(formData)
    : { ok: true as const, steps: [] };
  if (!assembly.ok) {
    redirect(`/manager/catalog?error=${encodeURIComponent(assembly.error)}`);
  }
  // Foto do prato opcional na criacao (mesmo upload da edicao).
  const photo = optionalImageFile(formData);
  if (!photo.ok) {
    redirect(`/manager/catalog?error=${photo.error}`);
  }
  if (photo.file) {
    const images = await countTenantRows(client, "product_images", manager.tenantId);
    if (images >= plan.limits.max_images) {
      redirect(
        `/manager/catalog?error=${encodeURIComponent(limitReachedMessage("imagens", plan.limits.max_images, plan.planName))}`,
      );
    }
  }
  let productId: string;
  try {
    const product = await createProduct(client, {
      tenant_id: manager.tenantId,
      category_id: formText(formData, "category_id"),
      name: formText(formData, "name"),
      description: formText(formData, "description") || null,
      price_cents: priceCents,
      cost_cents: costCents,
      is_available: formCheckbox(formData, "is_available"),
      is_featured: formCheckbox(formData, "is_featured"),
      sort_order: formInt(formData, "sort_order"),
    });
    productId = product.id;
    if (assembly.steps.length > 0) {
      await syncAssemblySteps(client, manager.tenantId, product.id, assembly.steps);
    }
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "product.create",
      entity: "products",
      entityId: product.id,
      after: { name: product.name, price_cents: product.price_cents, assembly_steps: assembly.steps.length },
    });
  } catch {
    redirect("/manager/catalog?error=save");
  }
  if (photo.file) {
    try {
      const storagePath = await uploadProductImageFile(manager.tenantId, productId, photo.file);
      await createProductImage(client, {
        tenant_id: manager.tenantId,
        product_id: productId,
        storage_path: storagePath,
        sort_order: 0,
      });
    } catch {
      // Produto e montagem ja salvos; a foto pode ser enviada na edicao.
      revalidatePath("/manager/catalog");
      redirect(`/manager/catalog/products/${productId}?error=upload`);
    }
  }
  revalidatePath("/manager/catalog");
  redirect("/manager/catalog");
}

export async function deleteProductAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  try {
    await deleteProduct(client, manager.tenantId, formText(formData, "id"));
  } catch {
    redirect("/manager/catalog?error=save");
  }
  revalidatePath("/manager/catalog");
  redirect("/manager/catalog");
}

/** Edicao do produto na página de detalhe (inclui a montagem). */
export async function updateProductAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const productId = formText(formData, "id");
  const priceCents = parsePriceBRL(formData.get("price"));
  if (priceCents === null) {
    redirect(`/manager/catalog/products/${productId}?error=price`);
  }
  const costRaw = formText(formData, "cost");
  const costCents = costRaw === "" ? null : parsePriceBRL(costRaw);
  if (costRaw !== "" && costCents === null) {
    redirect(`/manager/catalog/products/${productId}?error=price`);
  }
  // Sem o editor no formulario (montagem nao carregou na tela), as
  // etapas salvas ficam intactas: salvar o produto nunca apaga a
  // montagem por uma falha de leitura.
  const assemblyPresent = formData.get("assembly_present") === "1";
  const assembly = assemblyPresent
    ? assemblyFromForm(formData)
    : { ok: true as const, steps: [] };
  if (!assembly.ok) {
    redirect(`/manager/catalog/products/${productId}?error=${encodeURIComponent(assembly.error)}`);
  }
  try {
    const existing = await getProduct(client, manager.tenantId, productId);
    if (!existing) redirect(`/manager/catalog/products/${productId}?error=save`);
    await updateProduct(client, {
      id: productId,
      tenant_id: manager.tenantId,
      category_id: formText(formData, "category_id"),
      name: formText(formData, "name"),
      description: formText(formData, "description") || null,
      price_cents: priceCents,
      cost_cents: costCents,
      is_available: formCheckbox(formData, "is_available"),
      is_featured: formCheckbox(formData, "is_featured"),
      sort_order: formInt(formData, "sort_order"),
    });
    if (assemblyPresent) {
      await syncAssemblySteps(client, manager.tenantId, productId, assembly.steps);
    }
  } catch {
    redirect(`/manager/catalog/products/${productId}?error=save`);
  }
  revalidatePath("/manager/catalog");
  revalidatePath(`/manager/catalog/products/${productId}`);
  redirect(`/manager/catalog/products/${productId}`);
}
