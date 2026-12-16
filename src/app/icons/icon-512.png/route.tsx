import { renderKataGrowthIcon } from "@/modules/pwa/icon-image";

export const runtime = "edge";

/** Ícone 512x512 gerado em runtime (sem PNG binário no repositório). */
export function GET() {
  return renderKataGrowthIcon(512);
}
