/** qr - tipos (Fase 7). Mesas do salão e QR Codes (0005). */
export interface RestaurantTable {
  id: string;
  tenant_id: string;
  number: number;
  label: string | null;
  /** Area de servico (0022); null = sem area. */
  area_id: string | null;
  /** Foto propria do local (0022); null = usa a foto da area. */
  photo_path: string | null;
  created_at: string;
  updated_at: string;
}

/** Area de servico/ambiente (0022): Salao Interno, Varanda, Deck... */
export interface ServiceArea {
  id: string;
  tenant_id: string;
  name: string;
  photo_path: string | null;
  sort_order: number;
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
