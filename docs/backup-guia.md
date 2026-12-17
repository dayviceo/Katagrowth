# Backup do KataGrowth — guia de ativação

Atualizado em 2026-12-17: destino trocado do Cloudflare R2 (exige cartão
para ativar, mesmo no gratuito) para **repositório privado do GitHub**
`dayviceo/katagrowth-backups`, decisão do Dayvidson, sem cartão.
**Nada foi criado nem publicado ainda** — passo a passo do que falta, tudo
painel-a-painel, sem valor de segredo em chat, arquivo ou print.

## O que já está pronto (local)

- `.github/workflows/backup-supabase.yml` — toda semana (domingo 00:17 de
  Brasília) e manual: `pg_dump` (cliente Postgres 17, formato custom já
  compactado, schemas `public` + `auth` + `storage`) → criptografia AES-256
  (openssl, chave só no secret) → commit do `.enc` + `.sha256` no repo
  privado de backups → mantém os **8 backups mais novos** (remove os
  antigos no mesmo commit) → se falhar, abre issue no repositório do app.
  Falha alto se o arquivo passar de ~95 MB (limite de 100 MB do GitHub).
- `scripts/backup/restore.sh` — restore com travas (confirmação obrigatória,
  destino de produção exige liberação extra, confere SHA-256).
- **Restore testado de verdade** em 2026-12-17 com Postgres 16 descartável:
  banco de teste → dump → criptografia → descriptografia → restore em banco
  novo → contagens idênticas (tenants/products/orders/finance/auth.users e
  soma de pedidos). Chave errada falha sem aplicar nada.

## O que o Dayvidson precisa criar (uma vez, no PC dele)

### 1. Repositório privado de backups
GitHub → New repository → nome `katagrowth-backups` → **Private** →
sem README/gitignore/licença (pode nascer vazio; o workflow cria a branch).

### 2. Token fine-grained só para esse repo
GitHub → foto do perfil → Settings → Developer settings →
Personal access tokens → **Fine-grained tokens** → Generate new token:
- Nome: `katagrowth-backup`; validade: a maior que ele aceitar renovar
  (anotar a data — token vencido = backup para e abre issue).
- Repository access: **Only select repositories** → `katagrowth-backups`.
- Permissions → Repository permissions → **Contents: Read and write**.
  Nada além disso.
- Copiar o token na hora (só aparece uma vez) direto para o secret do
  passo 5, sem passar por chat/print.

### 3. Chave de criptografia do backup
Gerar uma senha longa e aleatória (gerenciador de senhas) e guardar
**fora do GitHub também** (gerenciador de senhas). Sem ela, backup não
abre — nem pra nós. Não reutilizar senha de outro serviço. Ela vira o
secret `BACKUP_ENCRYPTION_KEY`, mas a cópia de fora é a que salva no
desastre em que o GitHub também se perde.

### 4. String de conexão do Supabase
Supabase → projeto `katagrowth-food` → Connect → **Session pooler**
(ou Direct connection) → copiar a URI e trocar `[YOUR-PASSWORD]` pela
senha do banco (a senha definida na criação do projeto; se não lembrar,
Settings → Database → Reset database password — resetar não quebra o app,
que usa chaves de API, mas guardar a nova senha no gerenciador).
URI completa vira secret. Nunca colar em chat/print.

### 5. Secrets no GitHub (painel-a-painel)
GitHub → repositório `dayviceo/Katagrowth` → Settings → Secrets and
variables → Actions → New repository secret, um por vez — **só estes 3**:

| Secret | Valor (origem) |
|---|---|
| `SUPABASE_DB_URL` | URI de conexão do passo 4 |
| `BACKUP_ENCRYPTION_KEY` | chave do passo 3 |
| `BACKUP_REPO_TOKEN` | token fine-grained do passo 2 |

### 6. Subir o workflow (rota pelo PC dele)
O push snapshot atual **não tem permissão para criar arquivos em
`.github/workflows/`** (mesma limitação do gitleaks). Então o arquivo sobe
pelo editor web do GitHub no Chrome do Dayvidson, igual ao `gitleaks.yml`:
Add file → Create new file → caminho `.github/workflows/backup-supabase.yml`
→ colar o conteúdo local → commit direto na `main`. O
`scripts/backup/restore.sh` e este guia sobem pelo push normal.

## Primeira execução e prova

1. GitHub → repo `Katagrowth` → Actions → `backup-supabase` → Run workflow.
2. Verde + resumo com nome do arquivo; conferir no repo privado
   `katagrowth-backups` o commit com `katagrowth/katagrowth-<data>.dump.enc`
   e o `.sha256`.
3. Prova de restore (antes de confiar): baixar o `.enc` do repo privado,
   rodar o `restore.sh` contra um banco descartável (nunca produção) e
   conferir as contagens impressas. Repetir a prova a cada poucos meses.

## Limites honestos

- **GitHub não é storage infinito:** arquivo individual tem teto de
  100 MB (o workflow falha alto antes), repo tem limites práticos de
  tamanho e o plano gratuito não foi feito para arquivamento pesado.
  Banco pequeno criptografado cabe com folga por muito tempo; se crescer,
  migrar para R2/B2 (aí sim, com cartão) trocando só o passo de upload.
- **Histórico git guarda versões removidas:** a retenção de 8 tira o
  arquivo da ponta, mas ele continua recuperável no histórico do repo
  privado — bom para desastre, ruim para "apagar de verdade" e para
  tamanho do repo ao longo dos anos. Tudo vai criptografado, então o
  risco é espaço, não vazamento. Limpeza de histórico é operação manual
  futura, se um dia precisar.
- Backup é do **banco** (dados + estrutura dos schemas acima). Arquivos do
  Supabase Storage (fotos) **não** estão incluídos — o schema `storage`
  guarda os metadados, não os binários. Backup de arquivos é etapa separada.
- Semanal = perda máxima de até 7 dias de dados num desastre total. Antes
  do primeiro cliente pagante, avaliar frequência maior (diário ainda cabe,
  mas consome egress do Supabase Free — 5 GB/mês).
- Token fine-grained vence: anotar a validade; vencido, o workflow falha
  e abre issue — renovar é gerar outro e trocar o secret.
- Restore em projeto Supabase novo pode exigir reaplicar extensões/grants
  que vivem fora dos schemas dumpados; as migrations do repo são a fonte.
- Se o workflow falhar, ele abre issue — mas issue ninguém lê sozinha:
  conferir o Actions quando chegar o aviso.
