/**
 * catalog - serviço de domínio (Fase 4: FOOD MANAGER).
 * Todas as funções recebem o cliente de SESSAO do membro e o tenant_id
 * resolvido do vinculo em tenant_members (nunca do cliente). O RLS
 * (0008, policies *_tenant_access) reforca o isolamento no banco: mesmo
 * que o frontend envie outro tenant_id, o banco só devolve/grava linhas
 * do tenant do usuário. Soft-delete via deleted_at; nada e apagado de
 * verdade. Limites de plano sao checados nas server actions (ver
 * src/lib/manager/limits.ts), não aqui.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addonGroupSchema,
  addonOptionSchema,
  categorySchema,
  linkAddonGroupSchema,
  productImageSchema,
  productSchema,
  updateAddonGroupSchema,
  updateAddonOptionSchema,
  updateCategorySchema,
  updateProductSchema,
} from "@/modules/catalog/schemas";
import type {
  AddonGroup,
  AddonOption,
  Category,
  Product,
  ProductAddonGroup,
  ProductAssemblyStep,
  ProductImage,
} from "@/modules/catalog/types";
import type { AssemblyStepInput } from "@/modules/catalog/assembly";

const CATEGORY_COLS = "id, tenant_id, name, sort_order, is_active, deleted_at, created_at, updated_at";
const PRODUCT_COLS =
  "id, tenant_id, category_id, name, description, price_cents, cost_cents, is_available, is_featured, sort_order, deleted_at, created_at, updated_at";
const IMAGE_COLS = "id, tenant_id, product_id, storage_path, sort_order, approved, deleted_at, created_at";
const GROUP_COLS = "id, tenant_id, name, is_required, min_choices, max_choices, deleted_at, created_at";
const OPTION_COLS = "id, tenant_id, group_id, name, extra_price_cents, is_available, deleted_at, created_at";
const ASSEMBLY_COLS =
  "id, tenant_id, product_id, title, instruction, sort_order, deleted_at, created_at, updated_at";

/* ---------------- categorias ---------------- */

export async function listCategories(client: SupabaseClient, tenantId: string): Promise<Category[]> {
  const { data, error } = await client
    .from("categories")
    .select(CATEGORY_COLS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw new Error(`Falha ao listar categorias: ${error.message}`);
  return (data ?? []) as Category[];
}

export async function listDeletedCategories(client: SupabaseClient, tenantId: string): Promise<Category[]> {
  const { data, error } = await client
    .from("categories")
    .select(CATEGORY_COLS)
    .eq("tenant_id", tenantId)
    .not("deleted_at", "is", null)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Falha ao listar categorias removidas: ${error.message}`);
  return (data ?? []) as Category[];
}

export async function createCategory(client: SupabaseClient, input: unknown): Promise<Category> {
  const parsed = categorySchema.parse(input);
  const { data, error } = await client
    .from("categories")
    .insert({ tenant_id: parsed.tenant_id, name: parsed.name, sort_order: parsed.sort_order, is_active: parsed.is_active })
    .select(CATEGORY_COLS)
    .single();
  if (error) throw new Error(`Falha ao criar categoria: ${error.message}`);
  return data as Category;
}

export async function updateCategory(client: SupabaseClient, input: unknown): Promise<Category> {
  const parsed = updateCategorySchema.parse(input);
  const { data, error } = await client
    .from("categories")
    .update({ name: parsed.name, sort_order: parsed.sort_order, is_active: parsed.is_active })
    .eq("id", parsed.id)
    .eq("tenant_id", parsed.tenant_id)
    .is("deleted_at", null)
    .select(CATEGORY_COLS)
    .single();
  if (error) throw new Error(`Falha ao atualizar categoria: ${error.message}`);
  return data as Category;
}

/** Soft-delete: marca deleted_at. Falha se a categoria ainda tem produtos (FK restrict). */
export async function deleteCategory(client: SupabaseClient, tenantId: string, id: string): Promise<void> {
  const { error } = await client
    .from("categories")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao remover categoria: ${error.message}`);
}

export async function restoreCategory(client: SupabaseClient, tenantId: string, id: string): Promise<void> {
  const { error } = await client
    .from("categories")
    .update({ deleted_at: null })
    .eq("id", id)
    .eq("tenant_id", tenantId);
  if (error) throw new Error(`Falha ao restaurar categoria: ${error.message}`);
}

/* ---------------- produtos ---------------- */

export async function listProducts(client: SupabaseClient, tenantId: string): Promise<Product[]> {
  const { data, error } = await client
    .from("products")
    .select(PRODUCT_COLS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw new Error(`Falha ao listar produtos: ${error.message}`);
  return (data ?? []) as Product[];
}

export async function getProduct(client: SupabaseClient, tenantId: string, id: string): Promise<Product | null> {
  const { data, error } = await client
    .from("products")
    .select(PRODUCT_COLS)
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .single();
  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Falha ao buscar produto: ${error.message}`);
  }
  return data as Product;
}

export async function createProduct(client: SupabaseClient, input: unknown): Promise<Product> {
  const parsed = productSchema.parse(input);
  const { data, error } = await client
    .from("products")
    .insert({
      tenant_id: parsed.tenant_id,
      category_id: parsed.category_id,
      name: parsed.name,
      description: parsed.description ?? null,
      price_cents: parsed.price_cents,
      cost_cents: parsed.cost_cents ?? null,
      is_available: parsed.is_available,
      is_featured: parsed.is_featured,
      sort_order: parsed.sort_order,
    })
    .select(PRODUCT_COLS)
    .single();
  if (error) throw new Error(`Falha ao criar produto: ${error.message}`);
  return data as Product;
}

export async function updateProduct(client: SupabaseClient, input: unknown): Promise<Product> {
  const parsed = updateProductSchema.parse(input);
  const { data, error } = await client
    .from("products")
    .update({
      category_id: parsed.category_id,
      name: parsed.name,
      description: parsed.description ?? null,
      price_cents: parsed.price_cents,
      cost_cents: parsed.cost_cents ?? null,
      is_available: parsed.is_available,
      is_featured: parsed.is_featured,
      sort_order: parsed.sort_order,
    })
    .eq("id", parsed.id)
    .eq("tenant_id", parsed.tenant_id)
    .is("deleted_at", null)
    .select(PRODUCT_COLS)
    .single();
  if (error) throw new Error(`Falha ao atualizar produto: ${error.message}`);
  return data as Product;
}

export async function deleteProduct(client: SupabaseClient, tenantId: string, id: string): Promise<void> {
  const { error } = await client
    .from("products")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao remover produto: ${error.message}`);
}

/* ---------------- imagens do produto ---------------- */

export async function listProductImages(client: SupabaseClient, tenantId: string, productId: string): Promise<ProductImage[]> {
  const { data, error } = await client
    .from("product_images")
    .select(IMAGE_COLS)
    .eq("tenant_id", tenantId)
    .eq("product_id", productId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar imagens: ${error.message}`);
  return (data ?? []) as ProductImage[];
}

export async function createProductImage(
  client: SupabaseClient,
  input: {
    tenant_id: string;
    product_id: string;
    storage_path: string;
    sort_order?: number;
    approved?: boolean;
  },
): Promise<ProductImage> {
  const parsed = productImageSchema.parse(input);
  const { data, error } = await client
    .from("product_images")
    .insert({
      tenant_id: parsed.tenant_id,
      product_id: parsed.product_id,
      storage_path: parsed.storage_path,
      sort_order: parsed.sort_order,
      // Etapa 2: foto enviada pelo dono/gerente (catalog writer) entra
      // no cardapio na hora; ele oculta/remove quando quiser. Antes
      // nascia approved=false aguardando um Studio que nao existe e a
      // foto nunca aparecia para o cliente.
      approved: input.approved ?? true,
    })
    .select(IMAGE_COLS)
    .single();
  if (error) throw new Error(`Falha ao vincular imagem: ${error.message}`);
  return data as ProductImage;
}

export async function deleteProductImage(client: SupabaseClient, tenantId: string, id: string): Promise<void> {
  const { error } = await client
    .from("product_images")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao remover imagem: ${error.message}`);
}

/* ---------------- adicionais ---------------- */

export async function listAddonGroups(client: SupabaseClient, tenantId: string): Promise<AddonGroup[]> {
  const { data, error } = await client
    .from("addon_groups")
    .select(GROUP_COLS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar grupos de adicionais: ${error.message}`);
  return (data ?? []) as AddonGroup[];
}

export async function listAddonOptions(client: SupabaseClient, tenantId: string, groupId: string): Promise<AddonOption[]> {
  const { data, error } = await client
    .from("addon_options")
    .select(OPTION_COLS)
    .eq("tenant_id", tenantId)
    .eq("group_id", groupId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar opções: ${error.message}`);
  return (data ?? []) as AddonOption[];
}

export async function createAddonGroup(client: SupabaseClient, input: unknown): Promise<AddonGroup> {
  const parsed = addonGroupSchema.parse(input);
  const { data, error } = await client
    .from("addon_groups")
    .insert({
      tenant_id: parsed.tenant_id,
      name: parsed.name,
      is_required: parsed.is_required,
      min_choices: parsed.min_choices,
      max_choices: parsed.max_choices,
    })
    .select(GROUP_COLS)
    .single();
  if (error) throw new Error(`Falha ao criar grupo de adicionais: ${error.message}`);
  return data as AddonGroup;
}

/** Edita grupo existente sem remover/recriar (vinculos e opções ficam). */
export async function updateAddonGroup(client: SupabaseClient, input: unknown): Promise<AddonGroup> {
  const parsed = updateAddonGroupSchema.parse(input);
  const { data, error } = await client
    .from("addon_groups")
    .update({
      name: parsed.name,
      is_required: parsed.is_required,
      min_choices: parsed.min_choices,
      max_choices: parsed.max_choices,
    })
    .eq("id", parsed.id)
    .eq("tenant_id", parsed.tenant_id)
    .is("deleted_at", null)
    .select(GROUP_COLS)
    .maybeSingle();
  if (error) throw new Error(`Falha ao editar grupo de adicionais: ${error.message}`);
  if (!data) throw new Error("Grupo de adicionais não encontrado neste restaurante.");
  return data as AddonGroup;
}

export async function deleteAddonGroup(client: SupabaseClient, tenantId: string, id: string): Promise<void> {
  const { error } = await client
    .from("addon_groups")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao remover grupo: ${error.message}`);
}

export async function createAddonOption(client: SupabaseClient, input: unknown): Promise<AddonOption> {
  const parsed = addonOptionSchema.parse(input);
  const { data, error } = await client
    .from("addon_options")
    .insert({
      tenant_id: parsed.tenant_id,
      group_id: parsed.group_id,
      name: parsed.name,
      extra_price_cents: parsed.extra_price_cents,
      is_available: parsed.is_available,
    })
    .select(OPTION_COLS)
    .single();
  if (error) throw new Error(`Falha ao criar opção: ${error.message}`);
  return data as AddonOption;
}

/** Edita opção existente (ex.: corrigir Bacon de R$ 0,00 para R$ 5,00). */
export async function updateAddonOption(client: SupabaseClient, input: unknown): Promise<AddonOption> {
  const parsed = updateAddonOptionSchema.parse(input);
  const { data, error } = await client
    .from("addon_options")
    .update({
      name: parsed.name,
      extra_price_cents: parsed.extra_price_cents,
      is_available: parsed.is_available,
    })
    .eq("id", parsed.id)
    .eq("tenant_id", parsed.tenant_id)
    .is("deleted_at", null)
    .select(OPTION_COLS)
    .maybeSingle();
  if (error) throw new Error(`Falha ao editar opção: ${error.message}`);
  if (!data) throw new Error("Opcao de adicional não encontrada neste restaurante.");
  return data as AddonOption;
}

export async function deleteAddonOption(client: SupabaseClient, tenantId: string, id: string): Promise<void> {
  const { error } = await client
    .from("addon_options")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao remover opção: ${error.message}`);
}

export async function listProductAddonGroups(client: SupabaseClient, tenantId: string, productId: string): Promise<ProductAddonGroup[]> {
  const { data, error } = await client
    .from("product_addon_groups")
    .select("id, tenant_id, product_id, group_id, created_at")
    .eq("tenant_id", tenantId)
    .eq("product_id", productId);
  if (error) throw new Error(`Falha ao listar adicionais do produto: ${error.message}`);
  return (data ?? []) as ProductAddonGroup[];
}

/** Todos os vinculos grupo->produto do tenant (para a tela de Adicionais mostrar onde cada grupo esta). */
export async function listAddonGroupLinks(client: SupabaseClient, tenantId: string): Promise<ProductAddonGroup[]> {
  const { data, error } = await client
    .from("product_addon_groups")
    .select("id, tenant_id, product_id, group_id, created_at")
    .eq("tenant_id", tenantId);
  if (error) throw new Error(`Falha ao listar vinculos de adicionais: ${error.message}`);
  return (data ?? []) as ProductAddonGroup[];
}

export async function linkAddonGroupToProduct(client: SupabaseClient, input: unknown): Promise<ProductAddonGroup> {
  const parsed = linkAddonGroupSchema.parse(input);
  const { data, error } = await client
    .from("product_addon_groups")
    .insert({ tenant_id: parsed.tenant_id, product_id: parsed.product_id, group_id: parsed.group_id })
    .select("id, tenant_id, product_id, group_id, created_at")
    .single();
  if (error) throw new Error(`Falha ao vincular grupo ao produto: ${error.message}`);
  return data as ProductAddonGroup;
}

export async function unlinkAddonGroupFromProduct(client: SupabaseClient, tenantId: string, productId: string, groupId: string): Promise<void> {
  const { error } = await client
    .from("product_addon_groups")
    .delete()
    .eq("tenant_id", tenantId)
    .eq("product_id", productId)
    .eq("group_id", groupId);
  if (error) throw new Error(`Falha ao desvincular grupo: ${error.message}`);
}

/* ---------------- cadastro visual (Etapa 2, 0022) ---------------- */

/** Todas as imagens ativas do tenant (miniatura na lista do catalogo). */
export async function listTenantProductImages(
  client: SupabaseClient,
  tenantId: string,
): Promise<ProductImage[]> {
  const { data, error } = await client
    .from("product_images")
    .select(IMAGE_COLS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar imagens: ${error.message}`);
  return (data ?? []) as ProductImage[];
}

/** Mostra/oculta a foto no cardapio publico (approved editavel). */
export async function setProductImageApproved(
  client: SupabaseClient,
  tenantId: string,
  imageId: string,
  approved: boolean,
): Promise<void> {
  const { data, error } = await client
    .from("product_images")
    .update({ approved })
    .eq("id", imageId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`Falha ao atualizar a foto: ${error.message}`);
  if (!data) throw new Error("Foto não encontrada neste restaurante.");
}

/** Etapas de montagem do produto, na ordem de preparo (KDS le assim). */
export async function listAssemblySteps(
  client: SupabaseClient,
  tenantId: string,
  productId: string,
): Promise<ProductAssemblyStep[]> {
  const { data, error } = await client
    .from("product_assembly_steps")
    .select(ASSEMBLY_COLS)
    .eq("tenant_id", tenantId)
    .eq("product_id", productId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar a montagem: ${error.message}`);
  return (data ?? []) as ProductAssemblyStep[];
}

/** Contagem de etapas por produto (selo na lista do catalogo). */
export async function countAssemblyStepsByProduct(
  client: SupabaseClient,
  tenantId: string,
): Promise<Map<string, number>> {
  const { data, error } = await client
    .from("product_assembly_steps")
    .select("product_id")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao contar etapas de montagem: ${error.message}`);
  const counts = new Map<string, number>();
  for (const row of (data ?? []) as { product_id: string }[]) {
    counts.set(row.product_id, (counts.get(row.product_id) ?? 0) + 1);
  }
  return counts;
}

/**
 * Salva a montagem inteira na ordem enviada: atualiza etapas que ja
 * existiam (mesmo id), cria as novas e remove (soft-delete) as que
 * sairam da lista. sort_order = posicao. O produto precisa ser do
 * tenant (quem chama valida com getProduct antes).
 */
export async function syncAssemblySteps(
  client: SupabaseClient,
  tenantId: string,
  productId: string,
  steps: AssemblyStepInput[],
): Promise<void> {
  const existing = await listAssemblySteps(client, tenantId, productId);
  const existingIds = new Set(existing.map((s) => s.id));
  const keptIds = new Set<string>();

  for (const [index, step] of steps.entries()) {
    if (step.id && existingIds.has(step.id)) {
      keptIds.add(step.id);
      const { error } = await client
        .from("product_assembly_steps")
        .update({ title: step.title, instruction: step.instruction, sort_order: index })
        .eq("id", step.id)
        .eq("tenant_id", tenantId)
        .eq("product_id", productId)
        .is("deleted_at", null);
      if (error) throw new Error(`Falha ao salvar a montagem: ${error.message}`);
    } else {
      const { error } = await client.from("product_assembly_steps").insert({
        tenant_id: tenantId,
        product_id: productId,
        title: step.title,
        instruction: step.instruction,
        sort_order: index,
      });
      if (error) throw new Error(`Falha ao salvar a montagem: ${error.message}`);
    }
  }

  const removedIds = existing.filter((s) => !keptIds.has(s.id)).map((s) => s.id);
  if (removedIds.length > 0) {
    const { error } = await client
      .from("product_assembly_steps")
      .update({ deleted_at: new Date().toISOString() })
      .eq("tenant_id", tenantId)
      .eq("product_id", productId)
      .in("id", removedIds);
    if (error) throw new Error(`Falha ao remover etapas da montagem: ${error.message}`);
  }
}

/** Todas as etapas de montagem do tenant (KDS da cozinha, Etapa 3). */
export async function listTenantAssemblySteps(
  client: SupabaseClient,
  tenantId: string,
): Promise<ProductAssemblyStep[]> {
  const { data, error } = await client
    .from("product_assembly_steps")
    .select(ASSEMBLY_COLS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar a montagem: ${error.message}`);
  return (data ?? []) as ProductAssemblyStep[];
}
