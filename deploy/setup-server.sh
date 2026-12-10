#!/usr/bin/env bash
set -euo pipefail

echo "=== Preparando Servidor Linux para PrecificaHub (Docker) ==="

if [ "$(id -u)" -eq 0 ]; then
  SUDO=""
else
  SUDO="sudo"
fi

if [ -f /etc/os-release ]; then
  # shellcheck disable=SC1091
  . /etc/os-release
else
  echo "Não foi possível identificar a distribuição Linux (/etc/os-release ausente)."
  exit 1
fi

echo "Sistema detectado: ${ID} ${VERSION_ID:-}"

if ! command -v docker >/dev/null 2>&1; then
  echo "Instalando Docker Engine e Compose v2..."
  if [ "${ID}" = "ubuntu" ] || [ "${ID}" = "debian" ]; then
    ${SUDO} apt-get update
    ${SUDO} apt-get install -y ca-certificates curl gnupg lsb-release
    curl -fsSL https://get.docker.com | ${SUDO} sh
  elif [ "${ID}" = "ol" ] || [ "${ID}" = "rhel" ] || [ "${ID}" = "rocky" ] || [ "${ID}" = "almalinux" ]; then
    ${SUDO} dnf -y install dnf-plugins-core curl
    ${SUDO} dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
    ${SUDO} dnf -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    ${SUDO} systemctl enable --now docker
  else
    echo "Distribuição '${ID}' não suportada automaticamente. Instale Docker e Compose v2 manualmente."
    exit 1
  fi
else
  echo "Docker já instalado: $(docker --version)"
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "ERRO: Plugin 'docker compose' (v2) não encontrado."
  exit 1
fi

TARGET_USER="${SUDO_USER:-$USER}"
if [ "${TARGET_USER}" != "root" ]; then
  ${SUDO} usermod -aG docker "${TARGET_USER}" || true
  echo "Usuário '${TARGET_USER}' adicionado ao grupo 'docker'."
fi

echo "Configurando firewall interno do servidor para portas 80 e 443..."
if command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active --quiet firewalld; then
  ${SUDO} firewall-cmd --permanent --add-service=http
  ${SUDO} firewall-cmd --permanent --add-service=https
  ${SUDO} firewall-cmd --reload
  echo "Regras aplicadas via firewalld."
elif command -v ufw >/dev/null 2>&1 && ${SUDO} ufw status | grep -q "Status: active"; then
  ${SUDO} ufw allow 80/tcp
  ${SUDO} ufw allow 443/tcp
  echo "Regras aplicadas via ufw."
fi

${SUDO} mkdir -p /opt/precificahub/backups
if [ "${TARGET_USER}" != "root" ]; then
  ${SUDO} chown -R "${TARGET_USER}:${TARGET_USER}" /opt/precificahub
fi

echo ""
echo "Setup do servidor concluído com sucesso!"
echo "IMPORTANTE: Caso tenha acabado de entrar no grupo 'docker', faça logoff/login SSH (ou execute 'newgrp docker') antes do primeiro deploy."
