# Guia de Publicação com Docker em Produção — PrecificaHub

Este guia descreve como publicar o **PrecificaHub** em qualquer servidor ou VPS Linux (AWS EC2, DigitalOcean, Hetzner, Vultr, Hostinger, servidor próprio etc.) usando **Docker Compose**, com o **PostgreSQL** rodando em container persistente na mesma máquina.

---

## 1. Requisitos do servidor

- VPS/Servidor Linux (Ubuntu 22.04/24.04, Debian, Rocky/AlmaLinux/RHEL), arquitetura **AMD64** ou **ARM64**.
- Portas TCP **80** (e **443** quando ativar HTTPS) liberadas no painel de firewall do provedor.

---

## 2. Preparar o servidor e baixar o repositório

Conecte via SSH no servidor:

```bash
ssh usuario@SEU_IP_DO_SERVIDOR
```

Clone o repositório (ou copie os arquivos do projeto):

```bash
sudo mkdir -p /opt/precificahub
sudo chown -R $USER:$USER /opt/precificahub
git clone https://github.com/SEU_USUARIO/SEU_REPO.git /opt/precificahub/app
cd /opt/precificahub/app
```

Instale o Docker + Compose v2 e ajuste o firewall interno:

```bash
chmod +x deploy/*.sh
./deploy/setup-server.sh
```

> **Importante:** Se o script acabou de instalar o Docker ou adicionou seu usuário ao grupo `docker`, faça logoff/login SSH (ou execute `newgrp docker`) antes de continuar.

---

## 3. Configurar variáveis de produção

Crie `.env.production` a partir do modelo:

```bash
cp .env.production.example .env.production
nano .env.production
```

Altere obrigatoriamente:
- `POSTGRES_PASSWORD`: defina uma senha forte aleatória.
- `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD`: credenciais do administrador inicial.
- `APP_PORT=80` e `COOKIE_SECURE=false` se for acessar inicialmente via `http://SEU_IP`.

---

## 4. Subir a aplicação (2 opções)

### Opção A — Build local direto no servidor (recomendado)

Executa o PostgreSQL, aplica o schema (`prisma db push`), cria o seed inicial (`--seed`), compila a imagem Docker e valida `/api/health`:

```bash
./deploy/deploy.sh --seed
```

### Opção B — Puxar a imagem pronta do Docker Hub

O workflow [.github/workflows/docker-publish.yml](.github/workflows/docker-publish.yml) publica automaticamente a imagem multi-arch no **Docker Hub** (`SEU_DOCKER_ID/precificacao-plataformas:latest`) a cada push na branch `main` (requer os secrets `DOCKERHUB_USERNAME` e `DOCKERHUB_TOKEN` no GitHub Actions).

1. No `.env.production`, descomente e preencha:
   ```env
   APP_IMAGE=SEU_DOCKER_ID/precificacao-plataformas:latest
   ```
2. Suba o banco, inicialize schema/seed e baixe a imagem do Docker Hub:
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d postgres
   RUN_SEED=true docker compose -f docker-compose.prod.yml --env-file .env.production --profile tools run --rm --build db-init
   docker compose -f docker-compose.prod.yml --env-file .env.production pull app
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d app
   ```

Verifique o healthcheck:

```bash
curl http://127.0.0.1/api/health
```

---

## 5. Backup automático diário do PostgreSQL

O script `deploy/backup-db.sh` gera dumps compactados (`.sql.gz`) em `/opt/precificahub/app/backups` com retenção de 14 dias.

Agende no `crontab`:

```bash
crontab -e
```

Adicione para rodar todos os dias às **03:00**:

```cron
0 3 * * * /opt/precificahub/app/deploy/backup-db.sh >> /opt/precificahub/backups/cron-backup.log 2>&1
```

Para backup manual ou restauração:

```bash
./deploy/backup-db.sh
./deploy/restore-db.sh backups/precificacao_YYYYMMDD_HHMMSS.sql.gz
```

---

## 6. Atualizações futuras

```bash
cd /opt/precificahub/app
git pull
./deploy/deploy.sh
```

---

## 7. Ativando domínio próprio e HTTPS

1. Aponte o registro DNS (`A`) do domínio para o IP do servidor.
2. Coloque um proxy reverso com TLS automático (**Caddy** ou **Nginx + Certbot**) redirecionando `443` para `127.0.0.1:3030` (e ajuste `APP_PORT=127.0.0.1:3030` no `.env.production`).
3. Altere `COOKIE_SECURE=true` no `.env.production` e execute `./deploy/deploy.sh`.
