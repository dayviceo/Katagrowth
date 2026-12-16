import { renderKataGrowthIcon } from "@/modules/pwa/icon-image";

export const runtime = "edge";

/** Apple touch icon 180x180 gerado em runtime (sem PNG no repositório). */
export function GET() {
  return renderKataGrowthIcon(180);
}
