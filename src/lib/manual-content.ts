import type { PermissionCode } from "./permissions";

export type ManualCategoryId =
  | "visao-geral"
  | "precificacao"
  | "catalogo"
  | "integracoes"
  | "administracao";

export type ManualFeatureFlag = "inventory" | "ai" | "integrations";

export interface ManualCategory {
  id: ManualCategoryId;
  label: string;
  description: string;
}

export interface ManualQuickStartStep {
  stepNumber: number;
  title: string;
  description: string;
  href: string;
  actionLabel: string;
  requiredPermissions: PermissionCode[];
}

export interface ManualFormulaRule {
  label: string;
  detail: string;
}

export interface ManualSection {
  id: string;
  categoryId: ManualCategoryId;
  title: string;
  shortSummary: string;
  route: string;
  badge?: "BETA" | "IA";
  requiredPermissions: PermissionCode[];
  featureFlag?: ManualFeatureFlag;
  whenToUse: string;
  steps: string[];
  formulasOrRules?: ManualFormulaRule[];
  tips: string[];
  keywords: string[];
}

export interface ManualFaqItem {
  id: string;
  question: string;
  answer: string;
  relatedSectionId?: string;
}

export const MANUAL_QUICK_SEARCH_TAGS: readonly string[] = [
  "Calculadora",
  "Shopee",
  "Degraus IA",
  "Markup",
  "QR Code",
  "Kits",
  "Mercado Livre",
  "Frete cubado",
];

export const MANUAL_CATEGORIES: readonly ManualCategory[] = [
  {
    id: "visao-geral",
    label: "Visão Geral",
    description: "Painel executivo, relatórios gerenciais e inteligência artificial.",
  },
  {
    id: "precificacao",
    label: "Precificação",
    description: "Calculadora, matriz comparativa, tabelas salvas, canais, frete e taxas.",
  },
  {
    id: "catalogo",
    label: "Catálogo & Estoque",
    description: "Produtos, kits, importações, condições comerciais e contagem mobile.",
  },
  {
    id: "integracoes",
    label: "Integrações",
    description: "Conexão oficial com marketplaces e sincronização de anúncios.",
  },
  {
    id: "administracao",
    label: "Administração",
    description: "Usuários, perfis, parâmetros globais, marca e auditoria.",
  },
];

export const MANUAL_QUICK_START_STEPS: readonly ManualQuickStartStep[] = [
  {
    stepNumber: 1,
    title: "Configure Plataformas, Frete e Taxas",
    description:
      "Cadastre seus canais (Shopee, Mercado Livre, TikTok Shop etc.), ative tabelas de frete e aplique os presets oficiais de taxas variáveis.",
    href: "/plataformas",
    actionLabel: "Ir para Plataformas",
    requiredPermissions: ["platforms:view"],
  },
  {
    stepNumber: 2,
    title: "Cadastre ou Importe Produtos e Kits",
    description:
      "Informe SKU, EAN, nome, preço de custo e peso obrigatório (medidas são opcionais) ou suba sua planilha modelo em lote.",
    href: "/produtos",
    actionLabel: "Ir para Produtos",
    requiredPermissions: ["products:view"],
  },
  {
    stepNumber: 3,
    title: "Lance Condições Comerciais",
    description:
      "Quando conseguir custo de compra menor ou temporário com fornecedores, cadastre aqui para sobrescrever o custo base automaticamente.",
    href: "/produtos/negociacoes",
    actionLabel: "Ir para Condições",
    requiredPermissions: ["negotiations:view"],
  },
  {
    stepNumber: 4,
    title: "Revise os Parâmetros Globais",
    description:
      "Defina base do imposto (sobre custo ou venda), peso cubado, modo padrão (Margem/Markup), frete grátis e módulos ativos.",
    href: "/parametros",
    actionLabel: "Ir para Parâmetros",
    requiredPermissions: ["parameters:view"],
  },
  {
    stepNumber: 5,
    title: "Precifique, Salve e Otimize com IA",
    description:
      "Simule preços na Calculadora, salve Tabelas Criadas, compare canais na Matriz e use o Otimizador de Degraus da IA.",
    href: "/calculadora",
    actionLabel: "Abrir Calculadora",
    requiredPermissions: ["calculator:view"],
  },
];

export const MANUAL_SECTIONS: readonly ManualSection[] = [
  {
    id: "dashboard",
    categoryId: "visao-geral",
    title: "Dashboard Inicial",
    shortSummary:
      "Acompanhamento rápido da saúde do catálogo, cobertura de precificação e alertas prioritários.",
    route: "/",
    requiredPermissions: ["dashboard:view"],
    whenToUse:
      "Ao iniciar o dia para ter uma visão executiva de produtos cadastrados, canais ativos, preços em prejuízo e pendências imediatas.",
    steps: [
      "Observe os cartões principais para acompanhar total de produtos, kits, plataformas ativas e cobertura de precificação.",
      "Verifique o resumo de margens (negativa, baixa e saudável) e os indicadores por plataforma.",
      "Clique nos alertas exibidos para navegar diretamente aos itens que exigem ação (ex.: produtos sem custo ou condições vencendo).",
    ],
    tips: [
      "O limite do que é considerado 'margem baixa' é configurado em Parâmetros do Sistema.",
      "Aproveite o sino de notificações no cabeçalho para receber alertas em qualquer tela do sistema.",
    ],
    keywords: ["dashboard", "inicio", "painel", "resumo", "indicadores", "kpi"],
  },
  {
    id: "relatorios",
    categoryId: "visao-geral",
    title: "Relatórios do Gestor",
    shortSummary:
      "Análise gerencial detalhada de rentabilidade por plataforma, produto, tabela criada e condições comerciais.",
    route: "/relatorios",
    requiredPermissions: ["reports:view"],
    whenToUse:
      "Para auditar margens reais, localizar anúncios operando no prejuízo, avaliar desempenho de campanhas e exportar relatórios em Excel.",
    steps: [
      "Escolha a aba desejada (Visão Geral, Plataformas, Produtos, Tabelas Criadas ou Condições Comerciais).",
      "Aplique filtros por plataforma, status de margem (negativa, baixa ou saudável) e busca por SKU, EAN ou nome.",
      "Use o botão de exportação (quando seu perfil possuir 'reports:export') para baixar o consolidado em Excel (.xlsx).",
    ],
    formulasOrRules: [
      {
        label: "Classificação de margem",
        detail:
          "Prejuízo quando Lucro Líquido < R$ 0,00; Margem Baixa quando abaixo do piso configurado nos Parâmetros; Saudável nos demais casos.",
      },
      {
        label: "Identidade visual",
        detail:
          "As logos das plataformas cadastradas são exibidas nos relatórios gerenciais para leitura rápida entre canais.",
      },
    ],
    tips: [
      "Use o filtro ?status=negative (ou clique no alerta de prejuízos no sino) para corrigir primeiro os itens mais críticos.",
      "Compare a margem média das Tabelas Criadas para validar quais campanhas preservam o lucro líquido.",
    ],
    keywords: [
      "relatorio",
      "gestor",
      "prejuizo",
      "margem",
      "exportar",
      "excel",
      "xlsx",
      "analise",
    ],
  },
  {
    id: "copiloto-ia",
    categoryId: "visao-geral",
    title: "Copiloto IA, Diagnóstico e Otimizador de Degraus",
    shortSummary:
      "Assistente inteligente conectado aos dados reais de preços, taxas variáveis, frete e estoque.",
    route: "/ia",
    badge: "IA",
    requiredPermissions: ["ai:use"],
    featureFlag: "ai",
    whenToUse:
      "Para conversar com seus dados sem planilhas manuais, gerar diagnóstico automático de saúde comercial e encontrar produtos onde ajustar poucos reais aumenta o lucro líquido.",
    steps: [
      "Na aba 'Chat Copiloto', faça perguntas diretas como 'Quais SKUs estão com prejuízo?' ou 'Compare SKU-001 na Shopee a R$ 79,99 vs R$ 82,00'.",
      "Na aba 'Diagnóstico Inteligente', clique em 'Atualizar com IA' ou 'Reanalisar agora' para obter o score (0–100) e os principais gargalos.",
      "Na aba 'Otimizador de Degraus', filtre por 'Baixar preço' ou 'Subir preço' e por plataforma para ver onde trocar de faixa gera mais lucro líquido em R$/un.",
      "Clique em 'Calculadora' para ajustar o preço ou em 'Detalhar no Chat' para que o Copiloto explique os números do degrau.",
    ],
    formulasOrRules: [
      {
        label: "Otimizador de Degraus (100% matemático)",
        detail:
          "Testa automaticamente as fronteiras reais de FeeTable (ex.: Shopee 2026 CNPJ/CPF, TikTok) e ShippingTable (limiar de frete grátis do ML) priorizando 'vender mais barato e lucrar mais'.",
      },
      {
        label: "Modelos recomendados",
        detail:
          "No plano gratuito do Google AI Studio, prefira 'Gemini 2.5 Flash-Lite' (maior cota) ou 'Gemini 2.5 Flash' em Parâmetros.",
      },
    ],
    tips: [
      "Mesmo sem chave de API configurada, o Diagnóstico Inteligente e o Otimizador de Degraus funcionam 100% via cálculo determinístico!",
      "Os achados do Otimizador aparecem automaticamente como notificação 'IA' no sino do cabeçalho.",
    ],
    keywords: [
      "ia",
      "copiloto",
      "gemini",
      "chat",
      "diagnostico",
      "degrau",
      "degraus",
      "otimizador",
      "shopee",
      "lucrar mais",
      "barato",
    ],
  },
  {
    id: "calculadora",
    categoryId: "precificacao",
    title: "Calculadora de Precificação",
    shortSummary:
      "Simulação em tabela de preços de venda, taxas, frete, acréscimos/descontos, lucro líquido, margem e markup.",
    route: "/calculadora",
    requiredPermissions: ["calculator:view"],
    whenToUse:
      "Sempre que precisar calcular, revisar ou salvar preços de venda de um ou vários SKUs em uma plataforma específica.",
    steps: [
      "Selecione a Plataforma, a Tabela de Frete (ou frete manual) e, quando houver, a Tabela de Taxas Variáveis (ex.: Shopee 2026 CNPJ/CPF ou TikTok).",
      "Escolha o modo de cálculo (Margem %, Markup Líquido % ou Markup Multiplicador x) e informe a meta desejada.",
      "Adicione produtos manualmente, por EAN/SKU ou usando 'Escolher produtos em massa', ativando 'Outros acréscimos' ou 'Outros descontos' se necessário.",
      "Personalize quais colunas exibir no seletor de colunas e use o botão de salvar (ícone) para gravar preços atuais ou salvar como uma Tabela Criada.",
      "Se necessário, exporte a simulação completa em Excel (.xlsx).",
    ],
    formulasOrRules: [
      {
        label: "Lucro Bruto (pré-impostos)",
        detail:
          "Valor Venda − Custo Efetivo − Taxa − Frete − Outros Acréscimos − Outros Descontos.",
      },
      {
        label: "Imposto e Lucro Líquido",
        detail:
          "Por padrão: Imposto = Custo × 10% (ou sobre a Venda, se alterado em Parâmetros). Lucro Líquido = Lucro Bruto − Imposto.",
      },
      {
        label: "Margem % vs Markup",
        detail:
          "Margem % = (Lucro Líq. / Venda) × 100. Markup Líq. % = (Lucro Líq. / Custo) × 100. Fator Multiplicador = Venda / Custo.",
      },
      {
        label: "Regra de Frete Grátis",
        detail:
          "Obrigatório a partir de R$ 79,00 (configurável). Abaixo desse valor é opcional — quando ativado, aplica tarifa mínima de R$ 12,95.",
      },
    ],
    tips: [
      "Passe o mouse sobre os botões somente com ícone para ler o hint rápido da ação.",
      "Ative 'Simulador Ads & Cupom' para informar % de Ads (Shopee Ads / Mercado Ads) e Cupom da Loja — o sistema calcula automaticamente o ACOS Máximo de Equilíbrio e o ROAS Mínimo.",
      "Quando o produto possui Condição Comercial ativa ou é um Kit, o custo exibido já é o Custo Efetivo.",
      "Fique atento aos preços logo acima de R$ 79,00 / R$ 80,00 / R$ 100,00 / R$ 200,00 — confira o Otimizador de Degraus em /ia.",
    ],
    keywords: [
      "calculadora",
      "calculo",
      "precificacao",
      "preco",
      "venda",
      "lucro",
      "margem",
      "markup",
      "multiplicador",
      "imposto",
      "frete gratis",
      "colunas",
      "massa",
      "acrescimo",
      "desconto",
      "ads",
      "acos",
      "roas",
      "cupom",
    ],
  },
  {
    id: "historico-precos",
    categoryId: "precificacao",
    title: "Histórico de Custos e Preços",
    shortSummary:
      "Linha do tempo automática e gráfico de evolução de custos, condições comerciais e preços de venda por SKU.",
    route: "/precificacao/historico",
    requiredPermissions: ["history:view"],
    whenToUse:
      "Para auditar reajustes de fornecedores, acompanhar quando um preço foi alterado na Calculadora e entender a evolução da margem ao longo dos meses.",
    steps: [
      "Selecione um SKU específico para visualizar o gráfico SVG de Custo vs Preço de Venda.",
      "Filtre por Plataforma, Tipo de Evento (Custo Base, Condição Comercial ou Preço de Venda) e Período.",
      "Analise a coluna Variação (De → Para em R$ e %) e quem executou cada alteração.",
    ],
    tips: [
      "As alterações feitas no cadastro de produto, importações, condições comerciais e Calculadora são gravadas automaticamente.",
    ],
    keywords: [
      "historico",
      "evolucao",
      "grafico",
      "reajuste",
      "fornecedor",
      "linha do tempo",
      "variacao",
    ],
  },
  {
    id: "ponto-equilibrio-abc",
    categoryId: "visao-geral",
    title: "Ponto de Equilíbrio & Curva ABC de Lucro",
    shortSummary:
      "Cruza custos fixos mensais com a margem real dos SKUs para calcular quantas vendas empatam o mês e quais itens geram 80% do lucro.",
    route: "/financeiro/ponto-equilibrio",
    requiredPermissions: ["finance:view"],
    whenToUse:
      "Para planejar metas mensais de faturamento, controlar despesas fixas da operação e priorizar os produtos Classe A em estoque e mídia.",
    steps: [
      "Na aba 'Ponto de Equilíbrio & Custos Fixos', cadastre aluguel, equipe, sistemas e demais custos fixos mensais.",
      "Use o 'Simulador de Meta de Lucro Mensal' para saber o faturamento e as unidades necessárias para pagar os fixos + atingir a meta.",
      "Na aba 'Curva ABC de Lucro', informe os volumes mensais estimados por SKU×plataforma e clique em 'Salvar volumes estimados'.",
      "Filtre por Classe A (até 80% do lucro), B (80–95%), C (últimos 5%) ou D (itens sem lucro ou em prejuízo).",
    ],
    formulasOrRules: [
      {
        label: "Faturamento de Equilíbrio",
        detail: "Custos Fixos Mensais ÷ Margem Líquida Ponderada.",
      },
      {
        label: "Classificação Pareto (ABC/D)",
        detail:
          "Ordena itens por lucro líquido projetado: A até 80%, B de 80% a 95%, C últimos 5%, D lucro ≤ R$ 0,00.",
      },
    ],
    tips: [
      "Enquanto nenhum volume estimado for preenchido, o sistema simula automaticamente 1 unidade por anúncio para você já visualizar a Curva ABC.",
    ],
    keywords: [
      "ponto de equilibrio",
      "break even",
      "curva abc",
      "pareto",
      "custos fixos",
      "meta de lucro",
      "financeiro",
      "faturamento",
    ],
  },
  {
    id: "matriz-comparativa",
    categoryId: "precificacao",
    title: "Matriz Comparativa SKU × Plataformas",
    shortSummary:
      "Visão lado a lado comparando preço de venda, lucro líquido e margem % de cada SKU entre todos os canais.",
    route: "/precificacao/matriz",
    requiredPermissions: ["calculator:view", "products:view", "platforms:view"],
    whenToUse:
      "Para alinhar estratégia comercial entre Shopee, Mercado Livre, TikTok Shop e loja própria, detectando rapidamente canais desalinhados.",
    steps: [
      "Use os filtros de busca (SKU, EAN, nome, marca ou categoria) para recortar os produtos desejados.",
      "Compare lado a lado o Preço de Venda, Lucro Líquido (R$) e % Margem em cada coluna de plataforma.",
      "Observe destaques visuais quando o preço fica acima do concorrente cadastrado ou abaixo da margem mínima do SKU.",
      "Exporte a matriz em Excel para compartilhar com o time comercial.",
    ],
    tips: [
      "Preencha os campos opcionais 'Preço do Concorrente' e 'Margem Mínima (%)' no cadastro de produtos para habilitar alertas automáticos na matriz.",
    ],
    keywords: [
      "matriz",
      "comparativa",
      "canais",
      "lado a lado",
      "concorrente",
      "margem minima",
      "sku",
    ],
  },
  {
    id: "tabelas-criadas",
    categoryId: "precificacao",
    title: "Tabelas Criadas e Recálculo em 1 Clique",
    shortSummary:
      "Gestão de tabelas de precificação nomeadas, alertas de desatualização e recálculo automático.",
    route: "/precificacao/tabelas",
    requiredPermissions: ["pricing_tables:view"],
    whenToUse:
      "Para organizar campanhas, tabelas por marketplace, listas promocionais ou manter históricos recuperáveis na Calculadora.",
    steps: [
      "Na Calculadora, clique em salvar tabela e informe um nome, tipo de tabela e tipo de precificação.",
      "Acesse 'Tabelas Criadas' para listar, filtrar por plataforma ou status ('desatualizadas') e abrir qualquer tabela na Calculadora.",
      "Sempre que o custo de um produto mudar ou uma Condição Comercial expirar, o sistema sinaliza a tabela como desatualizada.",
      "Clique em 'Recalcular' para atualizar todos os preços em 1 clique preservando as metas e regras da tabela.",
    ],
    formulasOrRules: [
      {
        label: "Detecção de desatualização",
        detail:
          "Compara o custo gravado no snapshot de cada item da tabela com o Custo Efetivo atual do catálogo (incluindo kits e negociações vigentes).",
      },
    ],
    tips: [
      "Ative ou inative 'Outros acréscimos' e 'Outros descontos' diretamente na tabela quando precisar simular taxas extras de campanha.",
      "Clique no alerta de tabelas desatualizadas no sino para filtrar imediatamente apenas as pendentes.",
    ],
    keywords: [
      "tabelas criadas",
      "salvas",
      "desatualizada",
      "recalcular",
      "campanha",
      "snapshot",
    ],
  },
  {
    id: "tipos-precificacao",
    categoryId: "precificacao",
    title: "Tipos de Tabela e Tipos de Precificação",
    shortSummary:
      "Cadastro customizável de classificações para organizar suas tabelas salvas.",
    route: "/precificacao/tipos",
    requiredPermissions: ["pricing_options:view"],
    whenToUse:
      "Para padronizar categorias como 'Campanha Relâmpago', 'Black Friday', 'Atacado', 'Margem Alvo' ou 'Markup Padrão'.",
    steps: [
      "Alterne entre 'Tipos de Tabela' e 'Tipos de Precificação'.",
      "Cadastre novos nomes descritivos conforme o processo da sua equipe.",
      "Renomeie ou ative/inative opções antigas sem quebrar tabelas já salvas.",
    ],
    tips: [
      "Manter nomes padronizados facilita filtrar relatórios gerenciais e tabelas criadas por tipo de campanha.",
    ],
    keywords: ["tipos", "categoria", "classificacao", "nome", "tabela"],
  },
  {
    id: "plataformas-frete-taxas",
    categoryId: "precificacao",
    title: "Plataformas, Tabelas de Frete e Taxas Variáveis",
    shortSummary:
      "Configuração de N marketplaces com cores, logomarca, matrizes de frete reutilizáveis e taxas por faixa de preço.",
    route: "/plataformas",
    requiredPermissions: ["platforms:view"],
    whenToUse:
      "Ao adicionar um novo canal de venda ou atualizar regras oficiais de comissão, taxa fixa e frete (Shopee, ML, TikTok etc.).",
    steps: [
      "Cadastre a plataforma com nome, cor identificadora, logomarca (exibida nos Relatórios do Gestor) e comissão/taxa fixa padrão.",
      "Em 'Tabelas de Frete', crie matrizes por peso × preço (ou carregue a matriz oficial do Mercado Livre) e copie tabelas entre plataformas para reutilização.",
      "Em 'Tabelas de Taxas', crie faixas variáveis ou importe um preset oficial (Shopee 2026 CNPJ/CPF ou TikTok Shop 2026 com/sem Programa de Frete).",
      "Se necessário, configure exceção de peso cubado por tabela de frete (Global, Forçar Ativo ou Forçar Desativado).",
    ],
    formulasOrRules: [
      {
        label: "Shopee 2026 (presets)",
        detail:
          "CNPJ/CPF ≤450 pedidos: 20% + R$ 4,50 até R$ 79,99; 14% + R$ 16 (R$ 80–99,99); 14% + R$ 20 (R$ 100–199,99); 14% + R$ 26 (≥ R$ 200). CPF >450 soma +R$ 3,00 fixo.",
      },
      {
        label: "TikTok Shop (presets)",
        detail:
          "10% + R$ 4,00 até R$ 49,99; 6% + R$ 6,00 a partir de R$ 50,00. Opcional: +6% do Programa de Frete com teto de R$ 50,00/item.",
      },
    ],
    tips: [
      "É possível reutilizar uma mesma tabela de frete em várias plataformas sem precisar redigitar todas as faixas.",
      "Sempre que uma plataforma alterar comissões em 2026+, basta ajustar a faixa correspondente na Tabela de Taxas.",
    ],
    keywords: [
      "plataforma",
      "shopee",
      "mercado livre",
      "tiktok",
      "frete",
      "taxa",
      "variavel",
      "comissao",
      "logo",
      "preset",
      "cnpj",
      "cpf",
    ],
  },
  {
    id: "produtos-kits",
    categoryId: "catalogo",
    title: "Produtos, Kits e Importação em Lote",
    shortSummary:
      "Cadastro completo de SKUs simples e kits compostos, com EAN, peso obrigatório, medidas opcionais e planilha modelo.",
    route: "/produtos",
    requiredPermissions: ["products:view"],
    whenToUse:
      "Para manter o catálogo base atualizado, montar novos SKUs de kits e importar dezenas ou centenas de itens via Excel/CSV.",
    steps: [
      "Cadastre produtos informando SKU, Nome, Preço de Custo e Peso em kg (obrigatório). EAN, Marca, Categoria, Fornecedor e Medidas (L×C×A) são opcionais.",
      "Preencha 'Preço do Concorrente' e 'Margem Mínima (%)' se quiser alertas automáticos na Matriz Comparativa e no Diagnóstico IA.",
      "Para montar um Kit, ative a opção de Kit, escolha os produtos componentes e quantidades — o sistema gera um novo SKU, soma custos efetivos e peso/medidas automaticamente.",
      "Para importar em massa, baixe o modelo (.xlsx), preencha e envie pela opção de Importar Produtos (com permissão 'products:import').",
      "Use o seletor de colunas para deixar visíveis apenas os campos úteis para o seu trabalho.",
    ],
    formulasOrRules: [
      {
        label: "Custo de Kits",
        detail:
          "Se o kit não tiver condição comercial própria, seu custo efetivo é a soma do custo efetivo de cada componente multiplicado pela quantidade.",
      },
    ],
    tips: [
      "Sem medidas (L×C×A), o frete usa apenas o peso real; com medidas preenchidas e peso cubado ativo, considera o maior valor entre real e cubado.",
      "Filtre e busque rapidamente tanto por SKU quanto por EAN.",
    ],
    keywords: [
      "produto",
      "sku",
      "ean",
      "kit",
      "kits",
      "peso",
      "medidas",
      "custo",
      "importar",
      "planilha",
      "modelo",
      "excel",
      "csv",
    ],
  },
  {
    id: "estoque",
    categoryId: "catalogo",
    title: "Gestão de Estoque Multi-Depósito",
    shortSummary:
      "Controle de saldos por depósito, Kardex de movimentações, custo médio ponderado (CMP) e importação de planilha.",
    route: "/estoque",
    badge: "BETA",
    requiredPermissions: ["inventory:view"],
    featureFlag: "inventory",
    whenToUse:
      "Para acompanhar estoque físico, reservas, estoque disponível de kits, alertas de ruptura e histórico de entradas/saídas/ajustes.",
    steps: [
      "Certifique-se de que 'Usar Gestão de Estoque' está ativado em Parâmetros do Sistema.",
      "Cadastre seus depósitos (ex.: Estoque Principal, Galpão Full, Loja Física).",
      "Registre entradas, saídas, transferências ou ajustes pelo Kardex, ou importe saldos em lote usando o modelo Excel/CSV.",
      "Acompanhe o status de cada SKU (sem estoque, baixo ou saudável) considerando estoque mínimo e buffer de segurança.",
    ],
    formulasOrRules: [
      {
        label: "Disponível de Kits",
        detail:
          "Calculado automaticamente pelo componente limitante: menor valor de floor(disponível do componente / quantidade no kit).",
      },
      {
        label: "Custo Médio Ponderado (CMP)",
        detail:
          "Atualizado nas entradas com custo unitário; pode atualizar automaticamente o custo do produto se ativado em Parâmetros.",
      },
    ],
    tips: [
      "O botão de importação exige a permissão 'inventory:import' no perfil do usuário.",
      "Para evitar estoque negativo acidental, mantenha 'Permitir estoque negativo' desativado em Parâmetros.",
    ],
    keywords: [
      "estoque",
      "deposito",
      "kardex",
      "movimentacao",
      "cmp",
      "ruptura",
      "buffer",
      "importar",
      "beta",
    ],
  },
  {
    id: "contagem-mobile",
    categoryId: "catalogo",
    title: "Contagem Mobile e Balanço por QR Code",
    shortSummary:
      "Aplicativo mobile limpo acessado por QR Code (sem login no celular) para bipar produtos com a câmera e conciliar o estoque.",
    route: "/estoque",
    badge: "BETA",
    requiredPermissions: ["inventory:count"],
    featureFlag: "inventory",
    whenToUse:
      "Durante inventários rotativos ou balanços completos de depósito, permitindo que operadores contem itens usando apenas a câmera do celular.",
    steps: [
      "No computador, acesse Estoque → aba 'Balanço Mobile' e gere uma sessão de contagem selecionando o depósito (um QR Code exclusivo é exibido).",
      "No celular, aponte a câmera para o QR Code — a página mobile abre diretamente autenticada pelo token temporário (sem pedir login).",
      "Toque em 'Iniciar contagem', leia os códigos EAN ou SKU pela câmera (modos '+1 Auto' ou 'Informar Qtd', com lanterna opcional e digitação manual) e toque em 'Finalizar contagem' ao terminar.",
      "De volta ao sistema web, clique no banner 'Recuperar contagem realizada' para conferir divergências, ajustar quantidades manualmente ou marcar 'Zerar não contados'.",
      "Confirme a aplicação para gravar todos os ajustes de balanço em lote no Kardex.",
    ],
    tips: [
      "A rota mobile é exclusiva para celulares por usabilidade e segurança; o token do QR Code expira automaticamente e é invalidado após finalizar ou cancelar.",
      "A tela web atualiza automaticamente a cada 5 segundos enquanto a contagem está em andamento.",
    ],
    keywords: [
      "qrcode",
      "qr code",
      "mobile",
      "celular",
      "contagem",
      "balanco",
      "camera",
      "codigo de barras",
      "ean",
      "inventario",
      "recuperar",
    ],
  },
  {
    id: "condicoes-comerciais",
    categoryId: "catalogo",
    title: "Condições Comerciais",
    shortSummary:
      "Preços de compra negociados menores ou promocionais por SKU, com vigência e importação via planilha.",
    route: "/produtos/negociacoes",
    requiredPermissions: ["negotiations:view"],
    whenToUse:
      "Quando fechar compra especial com fornecedor, desconto por volume ou verba temporária que reduz o custo efetivo do produto.",
    steps: [
      "Cadastre manualmente uma condição informando produto, preço de compra negociado, fornecedor e datas de validade (opcional).",
      "Ou importe em lote usando o modelo Excel/CSV com SKU e preço de compra (permissão 'negotiations:import').",
      "Enquanto ativa e dentro da vigência, a condição é aplicada automaticamente na Calculadora, Matriz e Kits.",
      "Acompanhe alertas de vencimento próximo ou condições expiradas no sino de notificações.",
    ],
    formulasOrRules: [
      {
        label: "Prioridade de custo",
        detail:
          "Condição comercial ativa e vigente sempre sobrescreve o custo base na precificação. Ao vencer, o sistema volta automaticamente ao custo base.",
      },
    ],
    tips: [
      "Defina a antecedência do alerta de vencimento em Parâmetros (padrão: 7 dias).",
      "Quando uma condição expira, verifique em 'Tabelas Criadas' se alguma tabela precisa ser recalculada.",
    ],
    keywords: [
      "condicoes comerciais",
      "negociacoes",
      "negociacao",
      "desconto",
      "fornecedor",
      "validade",
      "expirada",
      "custo efetivo",
    ],
  },
  {
    id: "integracao-ml",
    categoryId: "integracoes",
    title: "Integração Mercado Livre",
    shortSummary:
      "Conexão oficial OAuth com PKCE para sincronizar anúncios, vincular por SKU/EAN e publicar preços com trava de segurança.",
    route: "/integracoes/mercadolivre",
    badge: "BETA",
    requiredPermissions: ["integrations:view"],
    featureFlag: "integrations",
    whenToUse:
      "Para importar anúncios da sua conta Mercado Livre, cruzar preços com o PrecificaHub e publicar atualizações de preço com proteção contra quedas bruscas.",
    steps: [
      "Garanta que o módulo 'Ativar Integrações de Marketplace' esteja habilitado em Parâmetros.",
      "Clique em 'Conectar Mercado Livre' para concluir a autorização segura via OAuth (auth.mercadolivre.com.br).",
      "Execute a sincronização para listar seus anúncios; o sistema vincula automaticamente por SKU ou EAN.",
      "Revise os vínculos e, com a permissão 'integrations:publish', publique os novos preços aprovados.",
    ],
    formulasOrRules: [
      {
        label: "Trava de queda máxima",
        detail:
          "Em Parâmetros, defina 'Queda máxima de preço no ML (%)' para impedir publicações acidentais que reduzam demais o preço do anúncio.",
      },
    ],
    tips: [
      "Tokens OAuth são armazenados criptografados no banco de dados.",
      "Configure o redirect URI exatamente como o endereço HTTPS de produção da aplicação.",
    ],
    keywords: [
      "mercado livre",
      "ml",
      "integracao",
      "oauth",
      "anuncio",
      "sincronizar",
      "publicar",
      "beta",
    ],
  },
  {
    id: "usuarios-perfis",
    categoryId: "administracao",
    title: "Usuários, Perfis e Permissões",
    shortSummary:
      "Controle de acesso baseado em funções (RBAC) com 58 permissões granulares por módulo e ação.",
    route: "/usuarios",
    requiredPermissions: ["users:view"],
    whenToUse:
      "Para cadastrar membros da equipe, definir quem pode ver custos, editar preços, importar planilhas, gerenciar taxas ou acessar configurações.",
    steps: [
      "Em 'Perfis e Permissões' (/perfis), crie perfis como Gestor, Precificador, Operador de Estoque ou Consulta marcando exatamente as permissões necessárias.",
      "Em 'Usuários' (/usuarios), crie a conta vinculando o usuário ao perfil desejado.",
      "Cada usuário pode alterar sua própria senha clicando no nome no topo ou acessando /perfil.",
    ],
    tips: [
      "Ative 'Forçar troca de senha padrão' em Parâmetros para exigir alteração imediata no primeiro acesso.",
      "Recursos novos como Tabelas de Taxas, Importação de Estoque, Contagem Mobile e Publicação ML possuem permissões próprias.",
    ],
    keywords: [
      "usuario",
      "perfil",
      "perfis",
      "permissao",
      "permissoes",
      "rbac",
      "senha",
      "acesso",
    ],
  },
  {
    id: "parametros",
    categoryId: "administracao",
    title: "Parâmetros do Sistema",
    shortSummary:
      "Central de regras globais: imposto, frete cubado, arredondamento, frete grátis, travas, estoque, IA e segurança.",
    route: "/parametros",
    requiredPermissions: ["parameters:view"],
    whenToUse:
      "Para adaptar o comportamento matemático e operacional do sistema às políticas da sua empresa sem alterar código.",
    steps: [
      "Ajuste parâmetros de Precificação: imposto padrão (% e base custo ou venda), modo padrão (Margem/Markup/Multiplicador), arredondamento psicológico (,90 / ,99), limiar de frete grátis e tarifa mínima.",
      "Configure Frete Cubado: ative/desative o uso global e ajuste o divisor (padrão 6000).",
      "Defina governança de Estoque e Integrações: ativar/desativar módulos, permitir estoque negativo, estoque mínimo/buffer padrão, CMP automático e trava de queda no ML.",
      "Escolha o modelo do Copiloto IA (ex.: Gemini 2.5 Flash-Lite para maior cota gratuita) e políticas de retenção de auditoria e sessão.",
    ],
    formulasOrRules: [
      {
        label: "Peso Cubado",
        detail:
          "Peso Cubado (kg) = (Largura × Comprimento × Altura em cm) / Divisor (padrão 6000). Quando ativo, o frete usa max(peso real, peso cubado).",
      },
    ],
    tips: [
      "Todos os novos parâmetros vêm pré-configurados com os valores clássicos do sistema para garantir zero surpresa.",
      "Desativar módulos como Estoque, IA ou Integrações oculta os menus automaticamente para manter a interface limpa.",
    ],
    keywords: [
      "parametros",
      "configuracao",
      "frete cubado",
      "divisor",
      "arredondamento",
      "imposto",
      "gemini",
      "trava",
      "margem negativa",
      "sessao",
    ],
  },
  {
    id: "personalizacao",
    categoryId: "administracao",
    title: "Personalização da Marca",
    shortSummary:
      "Customização de nome da empresa, subtítulo, cabeçalho, logomarca e paleta de cores do sistema.",
    route: "/configuracoes",
    requiredPermissions: ["settings:view"],
    whenToUse:
      "Para deixar o PrecificaHub com a identidade visual da sua empresa ou operação.",
    steps: [
      "Informe o nome da empresa, subtítulo da sidebar e título do cabeçalho.",
      "Escolha as cores principais e de fundo do menu lateral.",
      "Envie a logomarca da empresa e clique em salvar para aplicar em todo o sistema.",
    ],
    tips: [
      "Prefira logomarcas leves (PNG ou SVG com fundo transparente) para melhor nitidez na sidebar.",
    ],
    keywords: ["personalizacao", "marca", "logo", "logomarca", "cor", "cores", "tema"],
  },
  {
    id: "auditoria-notificacoes",
    categoryId: "administracao",
    title: "Auditoria e Central de Notificações",
    shortSummary:
      "Rastreabilidade completa de ações dos usuários e alertas automáticos em tempo real no sino do cabeçalho.",
    route: "/auditoria",
    requiredPermissions: ["audit:view"],
    whenToUse:
      "Para auditar quem alterou preços, parâmetros, tabelas, estoques ou consultou a IA, e monitorar riscos pelo sino.",
    steps: [
      "Na tela de Auditoria, filtre por usuário, entidade (produto, tabela, estoque, IA, auth) ou ação (CREATE, UPDATE, DELETE).",
      "No cabeçalho, clique no ícone de Sino para ver alertas consolidados: senha padrão, preços em prejuízo, tabelas desatualizadas, estoque crítico, condições vencidas/vencendo e oportunidades de degrau da IA.",
      "Clique em qualquer notificação para ir diretamente à tela responsável pela correção ou simulação.",
    ],
    tips: [
      "O período de retenção dos logs de auditoria pode ser ajustado em Parâmetros do Sistema.",
      "Clique no ícone de atualizar dentro do sino para recalcular os alertas na hora.",
    ],
    keywords: [
      "auditoria",
      "log",
      "logs",
      "notificacao",
      "notificacoes",
      "sino",
      "alerta",
      "alertas",
      "historico",
    ],
  },
];

export const MANUAL_FAQS: readonly ManualFaqItem[] = [
  {
    id: "faq-margem-markup",
    question: "Qual a diferença entre Margem %, Markup Líquido % e Multiplicador?",
    answer:
      "Na Margem %, o lucro líquido é medido sobre o Preço de Venda (ex.: vender a R$ 100 com R$ 20 de lucro = 20% de margem). No Markup Líquido %, o lucro líquido é medido sobre o Custo (ex.: custo R$ 50 com R$ 20 de lucro = 40% de markup). No Multiplicador, o preço de venda é um fator direto do custo (ex.: 2,00x sobre R$ 50 = R$ 100).",
    relatedSectionId: "calculadora",
  },
  {
    id: "faq-peso-cubado",
    question: "O que é Peso Cubado e quando devo ativar ou desativar?",
    answer:
      "Peso cubado mede o espaço ocupado pela caixa no transporte: (Largura × Comprimento × Altura em cm) ÷ 6000. Transportadoras e marketplaces cobram pelo maior valor entre peso real e cubado. Você pode controlar isso globalmente em Parâmetros ou criar exceção por tabela de frete.",
    relatedSectionId: "parametros",
  },
  {
    id: "faq-frete-gratis",
    question: "Como funciona a regra de Frete Grátis (R$ 79,00 / R$ 12,95)?",
    answer:
      "Produtos a partir de R$ 79,00 entram automaticamente na regra de frete grátis obrigatório. Abaixo desse valor o frete grátis é opcional — quando você ativa a opção para o item, o sistema garante uma tarifa mínima de R$ 12,95. Tanto o limiar quanto a tarifa mínima podem ser alterados em Parâmetros.",
    relatedSectionId: "calculadora",
  },
  {
    id: "faq-degraus-lucro",
    question: "Por que às vezes vender mais barato gera MAIS lucro líquido?",
    answer:
      "Plataformas como Shopee (2026), Mercado Livre e TikTok Shop têm degraus nas tabelas de taxa fixa ou frete grátis obrigatório. Por exemplo, na Shopee CNPJ, subir de R$ 79,99 para R$ 82,00 faz a taxa fixa saltar de R$ 4,50 para R$ 16,00 — reduzindo o lucro líquido em R$ 4,97/unidade! O Otimizador de Degraus calcula isso automaticamente e avisa no sino.",
    relatedSectionId: "copiloto-ia",
  },
  {
    id: "faq-custo-efetivo",
    question: "Como o sistema define o Custo Efetivo na Calculadora?",
    answer:
      "Se o produto tiver uma Condição Comercial ativa e dentro da validade, esse custo negociado vence o custo base. No caso de Kits sem negociação própria, o sistema soma automaticamente o custo efetivo de cada componente multiplicado pela quantidade.",
    relatedSectionId: "condicoes-comerciais",
  },
  {
    id: "faq-contagem-mobile",
    question: "Por que a Contagem de Estoque por QR Code só abre no celular?",
    answer:
      "A interface mobile foi desenhada para uso rápido com câmera traseira e uma mão no estoque, sem exigir tela de login no aparelho (o token temporário vem embutido no QR Code). No computador, você gera o QR Code, acompanha o progresso em tempo real e faz a conciliação final.",
    relatedSectionId: "contagem-mobile",
  },
];

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function filterManualSections(
  sections: readonly ManualSection[],
  options: { query?: string; categoryId?: ManualCategoryId | "all" } = {}
): ManualSection[] {
  const categoryId = options.categoryId ?? "all";
  const needle = normalizeSearchText(options.query ?? "");

  return sections.filter((section) => {
    if (categoryId !== "all" && section.categoryId !== categoryId) {
      return false;
    }
    if (!needle) return true;

    const haystack = normalizeSearchText(
      [
        section.title,
        section.shortSummary,
        section.whenToUse,
        section.route,
        ...section.steps,
        ...(section.formulasOrRules?.map((f) => `${f.label} ${f.detail}`) ?? []),
        ...section.tips,
        ...section.keywords,
      ].join(" ")
    );

    return haystack.includes(needle);
  });
}

export function filterManualFaqs(
  faqs: readonly ManualFaqItem[],
  query?: string
): ManualFaqItem[] {
  const needle = normalizeSearchText(query ?? "");
  if (!needle) return [...faqs];

  return faqs.filter((item) => {
    const haystack = normalizeSearchText(`${item.question} ${item.answer}`);
    return haystack.includes(needle);
  });
}

const ROUTE_TO_MANUAL_SECTION: ReadonlyArray<{
  match: (pathname: string) => boolean;
  sectionId: string;
}> = [
  { match: (p) => p === "/", sectionId: "dashboard" },
  { match: (p) => p.startsWith("/relatorios"), sectionId: "relatorios" },
  {
    match: (p) => p.startsWith("/financeiro/ponto-equilibrio"),
    sectionId: "ponto-equilibrio-abc",
  },
  { match: (p) => p.startsWith("/ia"), sectionId: "copiloto-ia" },
  { match: (p) => p.startsWith("/calculadora"), sectionId: "calculadora" },
  {
    match: (p) => p.startsWith("/precificacao/matriz"),
    sectionId: "matriz-comparativa",
  },
  {
    match: (p) => p.startsWith("/precificacao/tabelas"),
    sectionId: "tabelas-criadas",
  },
  {
    match: (p) => p.startsWith("/precificacao/tipos"),
    sectionId: "tipos-precificacao",
  },
  {
    match: (p) => p.startsWith("/precificacao/historico"),
    sectionId: "historico-precos",
  },
  {
    match: (p) => p.startsWith("/plataformas"),
    sectionId: "plataformas-frete-taxas",
  },
  {
    match: (p) => p.startsWith("/produtos/negociacoes"),
    sectionId: "condicoes-comerciais",
  },
  { match: (p) => p.startsWith("/produtos"), sectionId: "produtos-kits" },
  { match: (p) => p.startsWith("/estoque"), sectionId: "estoque" },
  {
    match: (p) => p.startsWith("/integracoes/mercadolivre"),
    sectionId: "integracao-ml",
  },
  {
    match: (p) => p.startsWith("/usuarios") || p.startsWith("/perfis"),
    sectionId: "usuarios-perfis",
  },
  { match: (p) => p.startsWith("/parametros"), sectionId: "parametros" },
  { match: (p) => p.startsWith("/configuracoes"), sectionId: "personalizacao" },
  {
    match: (p) => p.startsWith("/auditoria"),
    sectionId: "auditoria-notificacoes",
  },
];

export function resolveManualSectionForPath(
  pathname: string
): { id: string; title: string } | null {
  if (!pathname || pathname.startsWith("/manual")) {
    return null;
  }
  const matched = ROUTE_TO_MANUAL_SECTION.find((entry) =>
    entry.match(pathname)
  );
  if (!matched) return null;
  const section = MANUAL_SECTIONS.find((s) => s.id === matched.sectionId);
  return section ? { id: section.id, title: section.title } : null;
}
