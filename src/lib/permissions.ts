export interface PermissionDefinition {
  code: PermissionCode;
  name: string;
  module: PermissionModule;
  description: string;
}

export type PermissionModule =
  | "Dashboard"
  | "Relatórios"
  | "Financeiro"
  | "Calculadora"
  | "Tabelas de Precificação"
  | "Tipos de Precificação"
  | "Plataformas"
  | "Tabelas de Frete"
  | "Tabelas de Taxas"
  | "Produtos"
  | "Estoque"
  | "Condições Comerciais"
  | "Inteligência Artificial"
  | "Integrações"
  | "Usuários"
  | "Perfis"
  | "Configurações"
  | "Auditoria"
  | "Ajuda";

export const PERMISSION_CATALOG = [
  {
    code: "dashboard:view",
    name: "Visualizar Dashboard",
    module: "Dashboard",
    description: "Acessar o painel inicial e indicadores gerais.",
  },
  {
    code: "reports:view",
    name: "Visualizar Relatórios do Gestor",
    module: "Relatórios",
    description:
      "Acessar relatórios gerenciais de margens, plataformas e auditoria.",
  },
  {
    code: "reports:export",
    name: "Exportar Relatórios",
    module: "Relatórios",
    description: "Exportar relatórios gerenciais consolidados em Excel (.xlsx).",
  },
  {
    code: "history:view",
    name: "Visualizar Histórico de Custos e Preços",
    module: "Relatórios",
    description:
      "Consultar linha do tempo e gráficos de variação de custo e preço por SKU.",
  },
  {
    code: "finance:view",
    name: "Visualizar Ponto de Equilíbrio e Curva ABC",
    module: "Financeiro",
    description:
      "Acessar custos fixos, meta mensal de lucro, ponto de equilíbrio e Curva ABC de lucro.",
  },
  {
    code: "finance:manage",
    name: "Gerenciar Custos Fixos e Volumes Mensais",
    module: "Financeiro",
    description:
      "Cadastrar/editar/excluir custos fixos mensais e salvar volumes estimados de venda.",
  },
  {
    code: "finance:estimates",
    name: "Editar Volumes Mensais da Curva ABC",
    module: "Financeiro",
    description:
      "Editar e salvar volumes mensais estimados na Curva ABC sem gerenciar custos fixos.",
  },
  {
    code: "calculator:view",
    name: "Acessar Calculadora",
    module: "Calculadora",
    description:
      "Abrir a calculadora de precificação e simular preços e margens.",
  },
  {
    code: "calculator:edit",
    name: "Salvar Preços da Calculadora",
    module: "Calculadora",
    description: "Salvar preços de venda e frete por plataforma.",
  },
  {
    code: "calculator:export",
    name: "Exportar Planilha da Calculadora",
    module: "Calculadora",
    description: "Exportar a tabela da calculadora para Excel (.xlsx).",
  },
  {
    code: "calculator:simulate_ads",
    name: "Simular Ads e Cupom na Calculadora",
    module: "Calculadora",
    description:
      "Ativar o simulador de Ads (ACOS/ROAS) e Cupom da Loja na calculadora de precificação.",
  },
  {
    code: "pricing_tables:view",
    name: "Visualizar Tabelas Criadas",
    module: "Tabelas de Precificação",
    description: "Listar e carregar tabelas de precificação salvas.",
  },
  {
    code: "pricing_tables:create",
    name: "Criar Tabelas de Precificação",
    module: "Tabelas de Precificação",
    description: "Salvar novas tabelas nomeadas de precificação.",
  },
  {
    code: "pricing_tables:edit",
    name: "Editar Tabelas de Precificação",
    module: "Tabelas de Precificação",
    description:
      "Atualizar preços, produtos e parâmetros de tabelas salvas.",
  },
  {
    code: "pricing_tables:delete",
    name: "Excluir Tabelas de Precificação",
    module: "Tabelas de Precificação",
    description: "Remover tabelas de precificação salvas.",
  },
  {
    code: "pricing_options:view",
    name: "Visualizar Tipos de Precificação",
    module: "Tipos de Precificação",
    description:
      "Consultar tipos de tabela e tipos de precificação cadastrados.",
  },
  {
    code: "pricing_options:manage",
    name: "Gerenciar Tipos de Precificação",
    module: "Tipos de Precificação",
    description:
      "Criar, renomear, ativar/inativar e excluir tipos de tabela e precificação.",
  },
  {
    code: "platforms:view",
    name: "Visualizar Plataformas",
    module: "Plataformas",
    description: "Consultar plataformas de venda configuradas.",
  },
  {
    code: "platforms:create",
    name: "Adicionar Plataformas",
    module: "Plataformas",
    description: "Cadastrar novas plataformas (Shopee, ML, TikTok, etc.).",
  },
  {
    code: "platforms:edit",
    name: "Editar Plataformas",
    module: "Plataformas",
    description: "Alterar taxas padrão, status e dados de plataformas.",
  },
  {
    code: "platforms:delete",
    name: "Excluir Plataformas",
    module: "Plataformas",
    description: "Remover plataformas cadastradas.",
  },
  {
    code: "shipping:view",
    name: "Visualizar Tabelas de Frete",
    module: "Tabelas de Frete",
    description:
      "Consultar matrizes de frete e simular custos de envio por plataforma.",
  },
  {
    code: "shipping:manage",
    name: "Gerenciar Tabelas de Frete",
    module: "Tabelas de Frete",
    description:
      "Criar, editar, copiar entre plataformas e excluir tabelas e faixas de frete.",
  },
  {
    code: "fees:view",
    name: "Visualizar Tabelas de Taxas",
    module: "Tabelas de Taxas",
    description:
      "Consultar tabelas e faixas de taxas variáveis por plataforma.",
  },
  {
    code: "fees:manage",
    name: "Gerenciar Tabelas de Taxas",
    module: "Tabelas de Taxas",
    description:
      "Criar, importar modelos (Shopee/TikTok), editar e excluir tabelas e faixas de taxas.",
  },
  {
    code: "products:view",
    name: "Visualizar Produtos",
    module: "Produtos",
    description: "Listar e pesquisar produtos cadastrados.",
  },
  {
    code: "products:create",
    name: "Cadastrar Produtos",
    module: "Produtos",
    description: "Adicionar novos produtos com SKU, peso e dimensões.",
  },
  {
    code: "products:edit",
    name: "Editar Produtos",
    module: "Produtos",
    description: "Alterar dados e dimensões de produtos existentes.",
  },
  {
    code: "products:delete",
    name: "Excluir Produtos",
    module: "Produtos",
    description: "Remover produtos do catálogo.",
  },
  {
    code: "products:import",
    name: "Importar Produtos via Planilha",
    module: "Produtos",
    description:
      "Importar e atualizar catálogo de produtos em lote via Excel/CSV.",
  },
  {
    code: "negotiations:view",
    name: "Visualizar Condições Comerciais",
    module: "Condições Comerciais",
    description: "Consultar condições comerciais de compra por produto.",
  },
  {
    code: "negotiations:create",
    name: "Cadastrar Condições Comerciais",
    module: "Condições Comerciais",
    description: "Adicionar novas condições comerciais manualmente.",
  },
  {
    code: "negotiations:edit",
    name: "Editar Condições Comerciais",
    module: "Condições Comerciais",
    description: "Alterar preços negociados, validades e status.",
  },
  {
    code: "negotiations:delete",
    name: "Excluir Condições Comerciais",
    module: "Condições Comerciais",
    description: "Remover condições comerciais cadastradas.",
  },
  {
    code: "negotiations:import",
    name: "Importar Condições Comerciais",
    module: "Condições Comerciais",
    description:
      "Importar condições comerciais em lote via planilha Excel/CSV.",
  },
  {
    code: "users:view",
    name: "Visualizar Usuários",
    module: "Usuários",
    description: "Listar usuários e seus respectivos perfis.",
  },
  {
    code: "users:create",
    name: "Criar Usuários",
    module: "Usuários",
    description: "Cadastrar novos usuários no sistema.",
  },
  {
    code: "users:edit",
    name: "Editar Usuários",
    module: "Usuários",
    description: "Alterar perfil, status ou senha de usuários.",
  },
  {
    code: "users:delete",
    name: "Excluir Usuários",
    module: "Usuários",
    description: "Remover usuários do sistema.",
  },
  {
    code: "roles:view",
    name: "Visualizar Perfis",
    module: "Perfis",
    description: "Consultar perfis de acesso e matriz de permissões.",
  },
  {
    code: "roles:create",
    name: "Criar Perfis",
    module: "Perfis",
    description: "Criar novos perfis de acesso personalizados.",
  },
  {
    code: "roles:edit",
    name: "Editar Perfis",
    module: "Perfis",
    description: "Modificar nome e permissões de perfis.",
  },
  {
    code: "roles:delete",
    name: "Excluir Perfis",
    module: "Perfis",
    description: "Remover perfis não vinculados a usuários.",
  },
  {
    code: "settings:view",
    name: "Visualizar Personalização",
    module: "Configurações",
    description:
      "Acessar as configurações de identidade visual, nome e cores da empresa.",
  },
  {
    code: "settings:edit",
    name: "Editar Personalização",
    module: "Configurações",
    description:
      "Alterar nome da empresa, logomarca e paleta de cores do sistema.",
  },
  {
    code: "parameters:view",
    name: "Visualizar Parâmetros do Sistema",
    module: "Configurações",
    description:
      "Acessar a tela de parâmetros globais de frete cubado, margem/markup, arredondamento e alertas.",
  },
  {
    code: "parameters:edit",
    name: "Editar Parâmetros do Sistema",
    module: "Configurações",
    description:
      "Alterar parâmetros globais de cálculo, frete cubado, arredondamento e alertas.",
  },
  {
    code: "inventory:view",
    name: "Visualizar Estoque",
    module: "Estoque",
    description:
      "Consultar saldos por depósito, estoque calculado de kits e histórico Kardex.",
  },
  {
    code: "inventory:manage",
    name: "Gerenciar Estoque",
    module: "Estoque",
    description:
      "Registrar entradas, saídas, ajustes, transferências e gerenciar depósitos.",
  },
  {
    code: "inventory:import",
    name: "Importar Estoque via Planilha",
    module: "Estoque",
    description:
      "Importar saldos e entradas de estoque em lote via planilha Excel/CSV.",
  },
  {
    code: "inventory:count",
    name: "Realizar Balanço / Contagem Mobile",
    module: "Estoque",
    description:
      "Gerar QR Code de contagem mobile, recuperar contagens finalizadas e aplicar balanço de estoque.",
  },
  {
    code: "ai:use",
    name: "Usar Ferramentas de IA",
    module: "Inteligência Artificial",
    description:
      "Acessar o Copiloto de Precificação (chat com ferramentas) e Diagnósticos Inteligentes.",
  },
  {
    code: "ai:optimizer",
    name: "Usar Otimizador de Degraus de Preço",
    module: "Inteligência Artificial",
    description:
      "Acessar o Otimizador de Degraus, receber sugestões de degrau nas notificações e consultar oportunidades via IA.",
  },
  {
    code: "integrations:view",
    name: "Visualizar Integrações",
    module: "Integrações",
    description:
      "Consultar status de conexão e anúncios vinculados (ex.: Mercado Livre).",
  },
  {
    code: "integrations:manage",
    name: "Gerenciar Integrações",
    module: "Integrações",
    description:
      "Conectar contas, sincronizar anúncios e publicar preços/estoques nos marketplaces.",
  },
  {
    code: "integrations:publish",
    name: "Publicar Preços/Estoque nos Marketplaces",
    module: "Integrações",
    description:
      "Enviar atualizações de preço e saldo em lote diretamente para os anúncios conectados.",
  },
  {
    code: "audit:view",
    name: "Visualizar Auditoria e Manutenção",
    module: "Auditoria",
    description:
      "Consultar registros de auditoria e executar limpeza de sessões expiradas.",
  },
  {
    code: "manual:view",
    name: "Visualizar Manual de Uso e Ajuda Contextual",
    module: "Ajuda",
    description:
      "Acessar o Manual de Uso (/manual), ajuda contextual (?) no cabeçalho e guias na busca rápida.",
  },
] as const;

export type PermissionCode = (typeof PERMISSION_CATALOG)[number]["code"];

export const ALL_PERMISSION_CODES: PermissionCode[] = PERMISSION_CATALOG.map(
  (p) => p.code
);

export function hasPermission(
  userPermissions: readonly string[],
  required: PermissionCode
): boolean {
  return userPermissions.includes(required);
}

export function hasAnyPermission(
  userPermissions: readonly string[],
  requiredList: readonly PermissionCode[]
): boolean {
  return requiredList.some((perm) => userPermissions.includes(perm));
}
