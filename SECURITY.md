# Segurança — KataGrowth

O KataGrowth guarda dados de restaurantes e dos clientes deles (pedidos,
telefones, endereços). Se você encontrou uma vulnerabilidade, obrigado por
avisar com responsabilidade — e, por favor, **não exponha dado de nenhum
cliente** no relato.

## Como reportar

1. Se na aba **Security** deste repositório aparecer o botão
   **"Report a vulnerability"**, use ele: o relato fica privado entre você
   e o mantenedor.
2. Se esse botão não existir, abra uma **issue pública SEM nenhum detalhe
   sensível**: diga apenas que encontrou um problema de segurança e em qual
   área geral (ex.: "login", "pedidos"), sem passos de exploração, sem
   prints com dados reais e sem colar chaves ou tokens. O mantenedor entra
   em contato para receber os detalhes por canal privado.

Não há e-mail de segurança publicado nem programa de recompensa (bug
bounty) confirmado — não envie dados sensíveis para endereços que não
estejam neste arquivo.

## Escopo

- O site/aplicação KataGrowth em produção (`katagrowth.pages.dev` e
  domínios oficiais ligados a ele).
- Este repositório.

Fora do escopo: serviços de terceiros que o KataGrowth usa (Supabase,
Cloudflare, Brevo etc.) — vulnerabilidade neles deve ser reportada ao
próprio provedor.

## Regras para testar

- Teste **somente com a sua própria conta** e com restaurante/pedidos de
  teste criados por você.
- **Nunca teste em restaurante real** nem acesse, altere ou baixe dados de
  outro restaurante ou cliente. Se um teste mostrar dado de outra pessoa,
  pare na hora, não copie nada e reporte só o fato.
- Sem ataque de negação de serviço (DoS), sem spam, sem engenharia social
  e sem tentar adivinhar senha de conta alheia.
- Se encontrar uma chave ou segredo vazado, não use a chave: avise pelo
  canal acima (sem colar a chave inteira em issue pública).

## O que incluir no relato (canal privado)

- Onde está o problema (página/rota) e o impacto que você enxerga.
- Passos para reproduzir usando conta e dados de teste seus.
- Print ou vídeo apenas com dados fictícios/de teste.

Relatos de boa-fé, dentro destas regras, são bem-vindos e não serão
tratados como ataque.
