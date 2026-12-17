#!/usr/bin/env bash
# Restore de um backup do KataGrowth (arquivo .dump.enc baixado do R2).
#
# Uso:
#   BACKUP_ENCRYPTION_KEY='...' \
#   TARGET_DB_URL='postgresql://...' \
#   CONFIRM_RESTORE=yes \
#   bash scripts/backup/restore.sh caminho/katagrowth-AAAAMMDDTHHMMSSZ.dump.enc
#
# Travas de seguranca:
# - Sem CONFIRM_RESTORE=yes nao roda.
# - Se o destino parecer producao Supabase (*.supabase.co / pooler),
#   exige tambem ALLOW_PRODUCTION_RESTORE=yes.
# - A chave vem do ambiente; nunca cole a chave em arquivo do repo.
set -euo pipefail

FILE="${1:-}"
[ -n "$FILE" ] && [ -f "$FILE" ] || { echo "ERRO: informe o arquivo .dump.enc existente." >&2; exit 1; }
[ -n "${BACKUP_ENCRYPTION_KEY:-}" ] || { echo "ERRO: BACKUP_ENCRYPTION_KEY nao definida." >&2; exit 1; }
[ -n "${TARGET_DB_URL:-}" ] || { echo "ERRO: TARGET_DB_URL nao definida." >&2; exit 1; }
[ "${CONFIRM_RESTORE:-}" = "yes" ] || {
  echo "ERRO: defina CONFIRM_RESTORE=yes para confirmar que o destino pode ser sobrescrito." >&2; exit 1; }

case "$TARGET_DB_URL" in
  *supabase.co*|*pooler.supabase.com*)
    [ "${ALLOW_PRODUCTION_RESTORE:-}" = "yes" ] || {
      echo "ERRO: destino parece Supabase/producao. Defina ALLOW_PRODUCTION_RESTORE=yes se for isso mesmo." >&2; exit 1; }
    ;;
esac

# Integridade, se o .sha256 estiver ao lado.
if [ -f "$FILE.sha256" ]; then
  (cd "$(dirname "$FILE")" && sha256sum -c "$(basename "$FILE").sha256")
fi

TMP_DUMP="$(mktemp -t katagrowth-restore-XXXXXX.dump)"
trap 'rm -f "$TMP_DUMP"' EXIT

openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
  -in "$FILE" -out "$TMP_DUMP" -pass env:BACKUP_ENCRYPTION_KEY
test -s "$TMP_DUMP"

# Lista o conteudo antes de aplicar (falha cedo se arquivo/chave errados).
pg_restore --list "$TMP_DUMP" > /dev/null

pg_restore \
  --dbname="$TARGET_DB_URL" \
  --clean --if-exists \
  --no-owner --no-privileges \
  --exit-on-error \
  "$TMP_DUMP"

echo "Restore aplicado. Conferindo tabelas e contagens principais:"
psql "$TARGET_DB_URL" -v ON_ERROR_STOP=1 -Atc "
  select 'tabelas_public=' || count(*) from information_schema.tables
   where table_schema = 'public' and table_type = 'BASE TABLE';"
for t in tenants products orders finance_entries; do
  psql "$TARGET_DB_URL" -Atc \
    "select '$t=' || count(*) from public.$t;" 2>/dev/null \
    || echo "$t=(tabela ausente)"
done
echo "OK. Se as contagens batem com o esperado, o restore esta provado."
