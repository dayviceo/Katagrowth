# Backup do KataGrowth — guia de ativação

Preparado em 2026-12-17. **Nada foi criado nem publicado ainda** — este guia é o
passo a passo do que falta, tudo painel-a-painel, sem valor de segredo em chat,
arquivo ou print.

## O que já está pronto (local)

- `.github/workflows/backup-supabase.yml` — toda semana (domingo 00:17 de
  Brasília) e manual: `pg_dump` (cliente Postgres 17, formato custom já
  compactado, schemas `public` + `auth` + `storage`) → criptografia AES-256
  (openssl, chave só no secret) → upload no Cloudflare R2 → mantém os
  **8 backups mais novos** → se falhar, abre issue no repositório.
- `scripts/backup/restore.sh` — restore com travas (confirmação obrigatória,
  destino de produção exige liberação extra, confere SHA-256).
- **Restore testado de verdade** em 2026-12-17 com Postgres 16 descartável:
  banco de teste → dump → criptografia → descriptografia → restore em banco
  novo → contagens idênticas (tenants/products/orders/finance/auth.users e
  soma de pedidos). Chave errada falha sem aplicar nada.

## O que o Dayvidson precisa criar (uma vez)

### 1. Bucket no Cloudflare R2
Cloudflare → R2 → Create bucket → nome sugerido `katagrowth-backups`
(localização automática). O plano gratuito inclui 10 GB — backup semanal
criptografado de banco pequeno ocupa fração disso; retenção de 8 mantém folga.

### 2. Token de API do R2
Cloudflare → R2 → Manage R2 API Tokens → Create API Token →
permissão **Object Read & Write**, limitado ao bucket `katagrowth-backups`.
Anotar na hora (só aparece uma vez): Access Key ID e Secret Access Key.
O Account ID aparece na página do R2.

### 3. Chave de criptografia do backup
Gerar uma senha longa e aleatória (gerenciador de senhas) e guardar **fora**
do GitHub também (ex.: gerenciador de senhas). Sem ela, backup não abre —
nem pra nós. Não reutilizar senha de outro serviço.

### 4. String de conexão do Supabase
Supabase → projeto `katagrowth-food` → Connect → **Session pooler**
(ou Direct connection) → copiar a URI e trocar `[YOUR-PASSWORD]` pela senha
do banco. É essa URI completa que vira secret. Nunca colar em chat/print.

## Secrets no GitHub (painel-a-painel)

GitHub → repositório `dayviceo/Katagrowth` → Settings → Secrets and
variables → Actions → New repository secret, um por vez:

| Secret | Valor (origem) |
|---|---|
| `SUPABASE_DB_URL` | URI de conexão do passo 4 |
| `BACKUP_ENCRYPTION_KEY` | chave do passo 3 |
| `R2_ACCOUNT_ID` | Account ID da Cloudflare |
| `R2_BUCKET` | `katagrowth-backups` |
| `R2_ACCESS_KEY_ID` | Access Key ID do token R2 |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key do token R2 |

## Ativação do workflow (rota pelo PC dele)

O push snapshot atual **não tem permissão para criar arquivos em
`.github/workflows/`** (mesma limitação do gitleaks). Então o arquivo sobe
pelo editor web do GitHub no Chrome do Dayvidson, igual foi feito com o
`gitleaks.yml`: Add file → Create new file → caminho
`.github/workflows/backup-supabase.yml` → colar o conteúdo local → commit
direto na `main`. O `scripts/backup/restore.sh` e este guia podem subir pelo
push normal.

## Primeira execução e prova

1. GitHub → Actions → `backup-supabase` → Run workflow.
2. Verde + resumo com nome do arquivo; conferir no R2 o objeto
   `katagrowth/katagrowth-<data>.dump.enc` e o `.sha256`.
3. Prova de restore (antes de confiar): baixar o `.enc`, rodar o
   `restore.sh` contra um banco descartável (nunca produção) e conferir as
   contagens impressas. Repetir a prova a cada poucos meses.

## Limites honestos

- Backup é do **banco** (dados + estrutura dos schemas acima). Arquivos do
  Supabase Storage (fotos) **não** estão incluídos — o schema `storage`
  guarda os metadados, não os binários. Backup de arquivos é etapa separada.
- Semanal = perda máxima de até 7 dias de dados num desastre total. Antes do
  primeiro cliente pagante, avaliar frequência maior (diário ainda cabe no
  gratuito, mas consome egress do Supabase Free — 5 GB/mês).
- Restore em projeto Supabase novo pode exigir reaplicar extensões/grants que
  vivem fora dos schemas dumpados; as migrations do repo são a fonte disso.
- Se o workflow falhar, ele abre issue — mas issue ninguém lê sozinha:
  conferir o Actions quando chegar o aviso.
