/**
 * Ícone KataGrowth gerado em tempo de execução (next/og ImageResponse).
 *
 * Motivo: o push para o GitHub usa snapshot UTF-8 e rejeita arquivos
 * binários — nenhum PNG pode morar no repositório. As rotas
 * /icons/*.png desenham a marca nova (Parte C: tile tinta com canto
 * cortado da comanda, "K do trilho" em papel e marcador brasa — mesma
 * geometria de public/icon.svg e public/brand/) e devolvem PNG de
 * verdade, com cache longo. Vetor puro, sem fonte e sem imagem gerada.
 */
import { ImageResponse } from "next/og";

const INK = "#17211c";
const PAPER = "#f5f4ef";
const BRASA = "#d9480f";

/** Escala um ponto da grade 64 em torno do centro (zona segura maskable). */
function pt(x: number, y: number, scale: number): string {
  const nx = 32 + (x - 32) * scale;
  const ny = 32 + (y - 32) * scale;
  return `${nx.toFixed(2)} ${ny.toFixed(2)}`;
}

export function renderKataGrowthIcon(size: number, maskable = false): ImageResponse {
  // Maskable: fundo tinta sangrando até a borda e símbolo dentro da
  // zona segura central; comum/apple: tile sobre papel.
  const scale = maskable ? 0.72 : 1;
  const stroke = 9 * scale;
  const marker = 7 * scale;
  const [mx, my] = pt(45, 11, scale).split(" ").map(Number);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: maskable ? INK : PAPER,
        }}
      >
        <svg width={size} height={size} viewBox="0 0 64 64">
          {!maskable && (
            <path
              d="M12 2h30l20 20v30a10 10 0 0 1-10 10H12A10 10 0 0 1 2 52V12A10 10 0 0 1 12 2Z"
              fill={INK}
            />
          )}
          <path
            d={`M${pt(20, 16, scale)}L${pt(20, 48, scale)}M${pt(25.5, 33, scale)}L${pt(42, 19, scale)}M${pt(27, 36, scale)}L${pt(44, 48, scale)}`}
            fill="none"
            stroke={PAPER}
            strokeWidth={stroke}
          />
          <rect x={mx} y={my} width={marker} height={marker} fill={BRASA} />
        </svg>
      </div>
    ),
    {
      width: size,
      height: size,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    },
  );
}
