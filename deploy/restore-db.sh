#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Uso: ./deploy/restore-db.sh <caminho-do-arquivo.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
if [ ! -f "${BACKUP_FILE}" ]; then
  echo "ERRO: Arquivo não encontrado: ${BACKUP_FILE}"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${PROJECT_DIR}/.env.production"

if [ ! -f "${ENV_FILE}" ]; then
  echo "ERRO: Arquivo '${ENV_FILE}' não encontrado."
  exit 1
fi

set -a
# shellcheck disable=SC1090
. "${ENV_FILE}"
set +a

echo "ATENÇÃO: Esta operação vai sobrescrever os dados atuais do banco '${POSTGRES_DB:-precificacao}'!"
read -r -p "Digite 'RESTAURAR' para confirmar: " CONFIRM
if [ "${CONFIRM}" != "RESTAURAR" ]; then
  echo "Restauração cancelada."
  exit 1
fi

echo "Restaurando backup ${BACKUP_FILE}..."
gunzip -c "${BACKUP_FILE}" | docker exec -i -e PGPASSWORD="${POSTGRES_PASSWORD}" precificacao-postgres-prod \
  psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-precificacao}" -d "${POSTGRES_DB:-precificacao}"

echo "Restauração concluída com sucesso."
