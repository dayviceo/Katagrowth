import { renderKataGrowthIcon } from "@/modules/pwa/icon-image";

export const runtime = "edge";

/** Ícone 192x192 gerado em runtime (sem PNG binário no repositório). */
export function GET() {
  return renderKataGrowthIcon(192);
}
