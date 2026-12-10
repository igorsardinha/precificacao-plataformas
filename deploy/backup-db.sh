#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${PROJECT_DIR}/.env.production"
BACKUP_DIR="${PROJECT_DIR}/backups"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if [ ! -f "${ENV_FILE}" ]; then
  echo "ERRO: Arquivo '${ENV_FILE}' não encontrado."
  exit 1
fi

set -a
# shellcheck disable=SC1090
. "${ENV_FILE}"
set +a

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/precificacao_${TIMESTAMP}.sql.gz"

echo "Gerando backup do PostgreSQL em ${BACKUP_FILE}..."
docker exec -e PGPASSWORD="${POSTGRES_PASSWORD}" precificacao-postgres-prod \
  pg_dump -U "${POSTGRES_USER:-precificacao}" -d "${POSTGRES_DB:-precificacao}" --clean --if-exists \
  | gzip -9 > "${BACKUP_FILE}"

echo "Removendo backups com mais de ${RETENTION_DAYS} dias..."
find "${BACKUP_DIR}" -type f -name "precificacao_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete

echo "Backup concluído: $(du -h "${BACKUP_FILE}" | cut -f1)"
