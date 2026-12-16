import { renderKataGrowthIcon } from "@/modules/pwa/icon-image";

export const runtime = "edge";

/** Ícone maskable 512x512 (zona segura) gerado em runtime. */
export function GET() {
  return renderKataGrowthIcon(512, true);
}
