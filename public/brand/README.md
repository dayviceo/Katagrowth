# Marca KataGrowth — Parte C (proposta aguardando julgamento do dono)

## Tese: comanda no trilho
A identidade nasce da operação real do restaurante, não de template:
papel de comanda quente, tinta, verde-tempero contido (ação/pronto) e
**brasa só como marcador** — o quadrado que marca o pedido no trilho.
Sem gradiente roxo, sem vidro fosco, sem bento repetitivo, sem card
uniforme de raio único, sem pill em tudo, sem foto/dado inventado.

## Símbolo
"K do trilho": a haste vertical é o trilho onde as comandas penduram,
o braço sobe até o marcador brasa (pedido marcado/pronto) e a perna
sai para a entrega. Tile com o canto superior direito cortado (corte
da comanda) e o marcador morando nesse canto. Geometria em grade 64,
traço 11 (símbolo) / 9 (tile), vetor limpo sem raster embutido.

## Wordmark
Curvas vetoriais (não depende de fonte no aparelho): "Kata" extra-bold
+ "Growth" semibold, semicondensado de letreiro de balcão, tracking
apertado. No produto, títulos usam a fonte do sistema com intenção
(display apertado), rótulos em caixa alta espaçada e preço/número em
mono tabular (carimbo da comanda) — fonte baixada não entra porque
binário não mora no repositório (snapshot UTF-8); fonte de marca via
build é decisão futura do dono.

## Arquivos
- `katagrowth-logo.svg` / `-dark` / `-mono` / `-mono-white` — assinatura
- `katagrowth-symbol.svg` / `-dark` / `-mono` / `-mono-white` — símbolo
- `katagrowth-icon.svg` — tile (mesmo desenho de `public/icon.svg`,
  favicon e base dos PNGs PWA gerados em runtime)
- `katagrowth-pattern.svg` — padrão picote/trilho
- Componente no app: `src/components/brand/KataGrowthLogo.tsx`

## Paleta e contraste (WCAG AA medido)
| Cor | Claro | Escuro | Uso |
|---|---|---|---|
| Papel | `#f5f4ef` | `#0e1310` | fundo |
| Tinta | `#17211c` | `#f2f5f0` | texto (15,0:1 / 17,1:1) |
| Verde-tempero | `#146c3e` | `#7fbc97` | ação/pronto (branco sobre: 6,5:1) |
| Brasa | `#c2410c` gráfico · `#9a3412` texto | `#f2a65a` | marcador (4,7:1 · 6,6:1 · 9,3:1) |

## Sistema
Raio por função: etiqueta 6px · controle 10px · painel 16px com canto
picotado (4px no canto superior esquerdo). Profundidade de papel sobre
balcão (borda + sombra curta deslocada), barras fixas sólidas com
picote, densidade por função (operação densa, cardápio arejado).
Cardápio público: a cor/marca do restaurante continua mandando; a
KataGrowth assina estrutura, etiqueta, preço mono e crédito discreto.
Motion curto com easing único e `prefers-reduced-motion` desligando.
