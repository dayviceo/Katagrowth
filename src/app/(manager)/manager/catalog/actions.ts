"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { countTenantRows, getTenantPlanLimits, limitReachedMessage } from "@/lib/manager/limits";
import { recordManagerAudit } from "@/lib/manager/audit";
import { formCheckbox, formInt, formText, parsePriceBRL, requireCatalogWriter } from "@/lib/manager/forms";
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  restoreCategory,
  updateCategory,
  updateProduct,
} from "@/modules/catalog/service";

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
  try {
    const product = await createProduct(client, {
      tenant_id: manager.tenantId,
      category_id: formText(formData, "category_id"),
      name: formText(formData, "name"),
      description: formText(formData, "description") || null,
      price_cents: priceCents,
      is_available: formCheckbox(formData, "is_available"),
      is_featured: formCheckbox(formData, "is_featured"),
      sort_order: formInt(formData, "sort_order"),
    });
    await recordManagerAudit(client, {
      actorId: manager.user.id,
      tenantId: manager.tenantId,
      action: "product.create",
      entity: "products",
      entityId: product.id,
      after: { name: product.name, price_cents: product.price_cents },
    });
  } catch {
    redirect("/manager/catalog?error=save");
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

/** Edicao do produto na pagina de detalhe. */
export async function updateProductAction(formData: FormData): Promise<void> {
  const { manager, client } = await requireCatalogWriter();
  const priceCents = parsePriceBRL(formData.get("price"));
  if (priceCents === null) {
    redirect(`/manager/catalog/products/${formText(formData, "id")}?error=price`);
  }
  try {
    await updateProduct(client, {
      id: formText(formData, "id"),
      tenant_id: manager.tenantId,
      category_id: formText(formData, "category_id"),
      name: formText(formData, "name"),
      description: formText(formData, "description") || null,
      price_cents: priceCents,
      is_available: formCheckbox(formData, "is_available"),
      is_featured: formCheckbox(formData, "is_featured"),
      sort_order: formInt(formData, "sort_order"),
    });
  } catch {
    redirect(`/manager/catalog/products/${formText(formData, "id")}?error=save`);
  }
  revalidatePath("/manager/catalog");
  revalidatePath(`/manager/catalog/products/${formText(formData, "id")}`);
  redirect(`/manager/catalog/products/${formText(formData, "id")}`);
}
