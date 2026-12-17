/** qr - tipos (Fase 7). Mesas do salão e QR Codes (0005). */
export interface RestaurantTable {
  id: string;
  tenant_id: string;
  number: number;
  label: string | null;
  created_at: string;
  updated_at: string;
}

export interface QrCodeRecord {
  id: string;
  tenant_id: string;
  destination: "menu" | "table";
  table_id: string | null;
  token: string;
  created_at: string;
  updated_at: string;
}
