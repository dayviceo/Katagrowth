/**
 * Ícone KataGrowth gerado em tempo de execução (next/og ImageResponse).
 *
 * Motivo: o push para o GitHub usa snapshot UTF-8 e rejeita arquivos
 * binários — nenhum PNG pode morar no repositório. As rotas
 * /icons/*.png desenham a marca (K branco com seta de crescimento
 * verde sobre verde-escuro, coerente com public/icon.svg) e devolvem
 * PNG de verdade, com cache longo. Desenho vetorial simples em
 * JSX/SVG, sem fonte externa e sem imagem gerada.
 */
import { ImageResponse } from "next/og";

const BG = "#14532d"; // verde-escuro da marca (mesmo do icon.svg)
const ARROW = "#4ade80"; // verde claro legível sobre o fundo escuro
const LETTER = "#ffffff";

export function renderKataGrowthIcon(size: number, maskable = false): ImageResponse {
  // Maskable: arte dentro da zona segura (círculo central de 80%),
  // fundo sangrando até a borda para qualquer recorte do aparelho.
  const pad = maskable ? Math.round(size * 0.16) : Math.round(size * 0.08);
  const inner = size - pad * 2;
  const fontSize = Math.round(inner * 0.72);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: BG,
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: inner,
            height: inner,
            position: "relative",
          }}
        >
          <span
            style={{
              fontSize,
              fontWeight: 700,
              color: LETTER,
              lineHeight: 1,
              fontFamily: "sans-serif",
            }}
          >
            K
          </span>
          {/* Seta de crescimento cruzando o K, da base esquerda ao topo direito. */}
          <svg
            width={inner}
            height={inner}
            viewBox="0 0 100 100"
            style={{ position: "absolute", top: 0, left: 0 }}
          >
            <polyline
              points="18,78 44,52 58,64 84,30"
              fill="none"
              stroke={ARROW}
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points="66,28 85,28 85,47"
              fill="none"
              stroke={ARROW}
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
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
