# PrecificaHub — Sistema de Precificação Multicanal

Plataforma completa para gestão de catálogo, condições comerciais, tabelas de frete e cálculo de precificação multicanal (**Shopee**, **Mercado Livre**, **TikTok Shop** e **N novas plataformas**), construída com **Next.js 16 (App Router + TypeScript + Turbopack)**, **Tailwind CSS v4**, **Prisma ORM** e **PostgreSQL**.

## Principais Módulos

- **Autenticação e RBAC Granular**: Login com senha (`scrypt` + salt aleatório), sessão persistida em PostgreSQL (`Session`), cookie `HttpOnly`/`SameSite=Lax` e controle com **38 permissões em 12 módulos**.
- **Catálogo de Produtos, EAN e Kits**: Cadastro com SKU, EAN, custo base, peso obrigatório e dimensões opcionais (cálculo de peso cubado), composição de **Kits** com soma automática de custo/peso/cubagem e importação/exportação em `.xlsx`/`.csv`.
- **Condições Comerciais**: Gestão e importação em planilha de negociações de compra por SKU com vigência, aplicadas automaticamente como custo efetivo na calculadora e nos kits.
- **Plataformas e Tabelas de Frete Reutilizáveis**: Cadastro ilimitado de plataformas (com cor e logomarca opcional), comissão padrão, taxa fixa e matrizes de frete por faixa de peso × valor de venda — com suporte a reutilização entre plataformas e cópia de tabelas.
- **Calculadora de Precificação & Tabelas Salvas**: Cálculo e sugestão automática de preço por margem alvo, regras de frete grátis obrigatório (`>= R$ 79`) e piso (`R$ 12,95`), opções configuráveis de *Outros Acréscimos* e *Outros Descontos* (`R$` ou `%`), seleção em massa de SKUs, tipos de tabela/precificação customizáveis e histórico de tabelas salvas.
- **Dashboard e Relatórios do Gestor**: Indicadores executivos, análise de saúde de margem por plataforma/produto/tabela salva, alertas de auditoria e exportação `.xlsx` com logomarcas das plataformas.
- **Personalização da Empresa**: Configuração dinâmica de nome, subtítulo, título do cabeçalho, logomarca e paleta completa de cores do sistema.

---

## Como Rodar Localmente

### 1. Subir o PostgreSQL (Docker)

```powershell
docker compose up -d
```

Ou configure o `.env` apontando para um PostgreSQL local/externo (use `.env.example` como base):

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/precificacao?schema=public"
COOKIE_SECURE="false"
```

### 2. Sincronizar Schema e Popular o Banco (Seed)

```powershell
npx prisma generate
npx prisma db push
npm run db:seed
```

### 3. Iniciar a Aplicação

```powershell
npm run dev
```

Acesse `http://localhost:3030`.

**Credenciais iniciais do Administrador (seed de desenvolvimento):**
- **E-mail:** `admin@precificacao.local`
- **Senha:** `Admin@123`

---

## Publicação com Docker (Produção) e CI/CD no GitHub

- **Docker em Produção**: Utilize [Dockerfile](Dockerfile), [docker-compose.prod.yml](docker-compose.prod.yml), [.env.production.example](.env.production.example) e os scripts em `deploy/` seguindo o guia [DEPLOY_DOCKER.md](DEPLOY_DOCKER.md).
- **GitHub Actions**:
  - [CI](.github/workflows/ci.yml): executa `eslint`, `tsc --noEmit`, `npm test` e `next build` em cada push/PR na branch `main`.
  - [Docker Publish](.github/workflows/docker-publish.yml): compila e publica automaticamente imagem multi-arch (`linux/amd64` e `linux/arm64`) diretamente no **Docker Hub** ao fazer push na `main` ou tags `v*.*.*` (requer os secrets `DOCKERHUB_USERNAME` e `DOCKERHUB_TOKEN`).

---

## Scripts Disponíveis

- `npm run dev` — servidor de desenvolvimento na porta `3030`
- `npm run build` — build de produção (`standalone`)
- `npm run start` — servidor de produção na porta `3030`
- `npm run lint` — verificação ESLint
- `npm test` — suíte de testes unitários (`tsx --test`)
- `npm run db:generate` — gera o Prisma Client
- `npm run db:push` — aplica o schema no PostgreSQL
- `npm run db:seed` — popula permissões, perfis, admin, plataformas e catálogo inicial
