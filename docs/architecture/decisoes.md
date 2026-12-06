# Decisoes - DAYVI FOOD (Fase 2)

| ID | Decisao | Valor |
|---|---|---|
| D1 | Hospedagem Next.js | Testar Cloudflare Pages/Workers primeiro; fallback Vercel Pro se houver limitacao real. Vercel Hobby proibido para uso comercial. |
| D2 | Planos | Start R$49, Grow R$99, Pro R$199/mes. Limites numericos PROPOSTOS em `src/lib/plans/limits.ts` e no seed (a validar). |
| D3 | Assinatura | Sem trial gratuito; 5 dias de tolerancia + 10 dias de grace apos o vencimento; depois suspensao/expiracao. |
| D4 | Dominio oficial | katagrowth.com.br - subdominios `restaurante.katagrowth.com.br`. |
| D5 | Asaas | Pendente (Fase 8, sandbox primeiro). |

## Fase 3 — DAYVI MASTER (2026-12-05)

- Portao `platform_admin` em todas as rotas `/master` (perfil lido do
  banco a cada requisicao; login em `/master/login`).
- Migration 0012: politica `leads_service_role` (a 0008 nao permitia
  escrita em `leads` nem para service_role com FORCE RLS) — a aplicar no
  banco ao vivo antes de usar o CRM.
- Status inicial de tenant continua `'trial'` (default de 0002) apesar de
  D3 (sem trial): reconciliar na Fase 8 — criar tenant nao cria assinatura
  nem cobra nada.
- MRR do dashboard = receita contratada (planos ativos), nunca caixa recebido.

## Fase 5 — FOOD MENU (2026-12-05)

- Menu publico sem login: le somente as visoes `public_menu_*` com a anon
  key. Migration 0013: politicas SELECT restritas para `anon` (opcao (a);
  visoes `security_definer` rejeitadas para manter o isolamento no RLS)
  + 3 visoes novas (`public_menu_branding`, `public_menu_settings`,
  `public_menu_product_images`). A 0013 NAO foi aplicada no banco ao vivo.
- Revalidate do Menu: 300 s por tenant; sem revalidacao sob demanda na
  mudanca de catalogo (fase posterior).
- Templates: as 4 variantes compartilham o mesmo layout na Fase 5 e
  diferem em estilo (tipografia, espacamento, cantos); a personalizacao
  completa de template e a Fase 6.

## Modelo comercial (decidido pelo usuario, 2026-12-05)

Previa demonstrativa antes do pagamento; construcao personalizada completa
(identidade, cardapio, funcionalidades) somente apos pagamento confirmado.
A base e reutilizavel para qualquer negocio. Objetivo de longo prazo: pagar
planos de IA para otimizar a operacao e evoluir para operacao 100% automatica.
