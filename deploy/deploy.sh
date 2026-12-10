#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_DIR}"

ENV_FILE="${PROJECT_DIR}/.env.production"
COMPOSE_FILE="${PROJECT_DIR}/docker-compose.prod.yml"
RUN_SEED="false"

for arg in "$@"; do
  case "${arg}" in
    --seed)
      RUN_SEED="true"
      ;;
    *)
      echo "Opção desconhecida: ${arg}"
      echo "Uso: ./deploy/deploy.sh [--seed]"
      exit 1
      ;;
  esac
done

if [ ! -f "${ENV_FILE}" ]; then
  echo "ERRO: Arquivo '${ENV_FILE}' não encontrado."
  echo "Crie a partir do modelo: cp .env.production.example .env.production && nano .env.production"
  exit 1
fi

set -a
# shellcheck disable=SC1090
. "${ENV_FILE}"
set +a

if [ -z "${POSTGRES_PASSWORD:-}" ] || [ "${POSTGRES_PASSWORD}" = "TROQUE_POR_UMA_SENHA_FORTE_AQUI" ]; then
  echo "ERRO: Defina uma senha forte em POSTGRES_PASSWORD dentro de .env.production antes de publicar."
  exit 1
fi

if [ "${RUN_SEED}" = "true" ] && [ "${SEED_ADMIN_PASSWORD:-}" = "TroquePorSenhaForte@2026" ]; then
  echo "AVISO: SEED_ADMIN_PASSWORD ainda está com o valor de exemplo. Troque a senha do administrador após o primeiro login!"
fi

echo "[1/4] Subindo PostgreSQL de produção..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d postgres

echo "[2/4] Aplicando schema do banco (prisma db push)..."
RUN_SEED="${RUN_SEED}" docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" --profile tools run --rm --build db-init

echo "[3/4] Construindo e iniciando aplicação Next.js..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d --build app

echo "[4/4] Aguardando healthcheck em /api/health..."
APP_PORT="${APP_PORT:-80}"
HEALTH_URL="http://127.0.0.1:${APP_PORT}/api/health"

for attempt in $(seq 1 30); do
  if curl -fsS "${HEALTH_URL}" >/dev/null 2>&1; then
    echo ""
    echo "Deploy concluído! Saúde confirmada em ${HEALTH_URL}:"
    curl -fsS "${HEALTH_URL}"
    echo ""
    exit 0
  fi
  sleep 2
done

echo ""
echo "ERRO: Aplicação não respondeu saudável em ${HEALTH_URL} após 60s."
echo "Últimos logs do container 'app':"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" logs --tail=60 app
exit 1
