/**
 * qr - serviço de domínio (Fase 7).
 * Escrita com o cliente de sessão do manager: as policies
 * tables_tenant_access / qr_codes_tenant_access /
 * tenant_domains_tenant_access (0008) restringem ao tenant do
 * membro. O tenant_id vem sempre da sessão, nunca do formulario.
 * Exclusao e logica (deleted_at), como no resto do catálogo.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { QrCodeRecord, RestaurantTable } from "@/modules/qr/types";
import type { TenantDomain } from "@/modules/tenancy/types";

const TABLE_COLUMNS = "id, tenant_id, number, label, created_at, updated_at";
const QR_COLUMNS = "id, tenant_id, destination, table_id, token, created_at, updated_at";

export async function listTables(
  client: SupabaseClient,
  tenantId: string,
): Promise<RestaurantTable[]> {
  const { data, error } = await client
    .from("tables")
    .select(TABLE_COLUMNS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("number", { ascending: true });
  if (error) throw new Error(`Falha ao listar mesas: ${error.message}`);
  return (data ?? []) as RestaurantTable[];
}

export async function listQrCodes(
  client: SupabaseClient,
  tenantId: string,
): Promise<QrCodeRecord[]> {
  const { data, error } = await client
    .from("qr_codes")
    .select(QR_COLUMNS)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar QR Codes: ${error.message}`);
  return (data ?? []) as QrCodeRecord[];
}

function newToken(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

/** Registra (uma vez) o QR geral do menu. Idempotente por tenant. */
export async function ensureMenuQrCode(
  client: SupabaseClient,
  tenantId: string,
): Promise<QrCodeRecord> {
  const existing = (await listQrCodes(client, tenantId)).find(
    (q) => q.destination === "menu",
  );
  if (existing) return existing;
  const { data, error } = await client
    .from("qr_codes")
    .insert({ tenant_id: tenantId, destination: "menu", table_id: null, token: newToken() })
    .select(QR_COLUMNS)
    .single();
  if (error) throw new Error(`Falha ao registrar QR do menu: ${error.message}`);
  return data as QrCodeRecord;
}

/**
 * Cria a mesa e o QR dela. Se o número já existiu e foi excluido
 * (deleted_at), revive a linha — o unique (tenant_id, number) de
 * 0005 não enxerga a exclusao logica.
 */
export async function createTableWithQr(
  client: SupabaseClient,
  tenantId: string,
  input: { number: number; label: string | null },
): Promise<{ table: RestaurantTable; qr: QrCodeRecord }> {
  const { data: previous } = await client
    .from("tables")
    .select(TABLE_COLUMNS)
    .eq("tenant_id", tenantId)
    .eq("number", input.number)
    .maybeSingle();

  let table: RestaurantTable;
  if (previous) {
    const { data, error } = await client
      .from("tables")
      .update({ label: input.label, deleted_at: null })
      .eq("id", (previous as RestaurantTable).id)
      .eq("tenant_id", tenantId)
      .select(TABLE_COLUMNS)
      .single();
    if (error) throw new Error(`Falha ao reativar mesa: ${error.message}`);
    table = data as RestaurantTable;
  } else {
    const { data, error } = await client
      .from("tables")
      .insert({ tenant_id: tenantId, number: input.number, label: input.label })
      .select(TABLE_COLUMNS)
      .single();
    if (error) throw new Error(`Falha ao criar mesa: ${error.message}`);
    table = data as RestaurantTable;
  }

  const existingQr = (await listQrCodes(client, tenantId)).find(
    (q) => q.destination === "table" && q.table_id === table.id,
  );
  if (existingQr) return { table, qr: existingQr };

  const { data: qr, error: qrError } = await client
    .from("qr_codes")
    .insert({
      tenant_id: tenantId,
      destination: "table",
      table_id: table.id,
      token: newToken(),
    })
    .select(QR_COLUMNS)
    .single();
  if (qrError) throw new Error(`Falha ao gerar QR da mesa: ${qrError.message}`);
  return { table, qr: qr as QrCodeRecord };
}

export async function updateTable(
  client: SupabaseClient,
  tenantId: string,
  tableId: string,
  input: { number: number; label: string | null },
): Promise<RestaurantTable> {
  const { data, error } = await client
    .from("tables")
    .update({ number: input.number, label: input.label })
    .eq("id", tableId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .select(TABLE_COLUMNS)
    .single();
  if (error) throw new Error(`Falha ao editar mesa: ${error.message}`);
  return data as RestaurantTable;
}

/** Exclusao logica da mesa e do QR dela (o QR impresso para de valer na Fase 9). */
export async function deleteTable(
  client: SupabaseClient,
  tenantId: string,
  tableId: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error: qrError } = await client
    .from("qr_codes")
    .update({ deleted_at: now })
    .eq("tenant_id", tenantId)
    .eq("table_id", tableId)
    .is("deleted_at", null);
  if (qrError) throw new Error(`Falha ao excluir QR da mesa: ${qrError.message}`);
  const { error } = await client
    .from("tables")
    .update({ deleted_at: now })
    .eq("id", tableId)
    .eq("tenant_id", tenantId)
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao excluir mesa: ${error.message}`);
}

/* ---------------- domínios do tenant (leitura + solicitacao) ---------------- */

export async function listTenantDomains(
  client: SupabaseClient,
  tenantId: string,
): Promise<TenantDomain[]> {
  const { data, error } = await client
    .from("tenant_domains")
    .select("id, tenant_id, domain, type, verified_at, created_at")
    .eq("tenant_id", tenantId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Falha ao listar domínios: ${error.message}`);
  return (data ?? []) as TenantDomain[];
}

/**
 * Solicita um domínio personalizado: grava o pedido (type=custom,
 * verified_at nulo). NAO ativa nada — DNS/Cloudflare continuam
 * manuais e futuros (D4). O status honesto e "solicitado".
 */
export async function requestCustomDomain(
  client: SupabaseClient,
  tenantId: string,
  domain: string,
): Promise<TenantDomain> {
  const { data, error } = await client
    .from("tenant_domains")
    .insert({ tenant_id: tenantId, domain, type: "custom", verified_at: null })
    .select("id, tenant_id, domain, type, verified_at, created_at")
    .single();
  if (error) throw new Error(`Falha ao solicitar domínio: ${error.message}`);
  return data as TenantDomain;
}

/** Cancela uma solicitacao de domínio personalizado (exclusao logica). */
export async function cancelCustomDomain(
  client: SupabaseClient,
  tenantId: string,
  domainId: string,
): Promise<void> {
  const { error } = await client
    .from("tenant_domains")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", domainId)
    .eq("tenant_id", tenantId)
    .eq("type", "custom")
    .is("deleted_at", null);
  if (error) throw new Error(`Falha ao cancelar domínio: ${error.message}`);
}
