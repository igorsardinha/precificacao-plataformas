import type { PermissionCode } from "./permissions";

export const LATEST_RELEASE_ID = "2026-12-31";
export const LATEST_RELEASE_DATE_LABEL = "31/12/2026";

export type WhatsNewBadgeTone =
  | "indigo"
  | "emerald"
  | "sky"
  | "amber"
  | "violet"
  | "slate";

export interface WhatsNewItem {
  id: string;
  badge: string;
  badgeTone: WhatsNewBadgeTone;
  isBeta?: boolean;
  title: string;
  description: string;
  href?: string;
  requiredPermission?: PermissionCode;
}

export interface WhatsNewRelease {
  id: string;
  dateLabel: string;
  headline: string;
  items: readonly WhatsNewItem[];
}

export const LATEST_RELEASE_ITEMS: readonly WhatsNewItem[] = [
  {
    id: "price-cliff-optimizer",
    badge: "Lucro",
    badgeTone: "violet",
    title: "Alerta automático para lucrar mais nos degraus de preço",
    description:
      "O sistema identifica sozinho quando vale a pena ajustar o preço de venda para pagar menos taxa ou frete e ganhar mais por unidade. As sugestões aparecem nas notificações e na nova aba Otimizador de Degraus.",
    href: "/ia?tab=otimizador",
    requiredPermission: "ai:optimizer",
  },
  {
    id: "mobile-stock-count",
    badge: "Estoque",
    badgeTone: "amber",
    isBeta: true,
    title: "Contagem de estoque pelo celular com QR Code",
    description:
      "Gere um código na tela de Estoque, aponte a câmera do celular e faça a contagem dos produtos sem precisar digitar login. Ao finalizar, recupere tudo direto no computador.",
    href: "/estoque",
    requiredPermission: "inventory:count",
  },
  {
    id: "break-even-and-abc",
    badge: "Financeiro",
    badgeTone: "emerald",
    title: "Ponto de Equilíbrio e Curva ABC de Lucro",
    description:
      "Cadastre seus custos fixos mensais e descubra quanto precisa vender para cobrir as despesas. Acompanhe também quais produtos trazem a maior parte do seu lucro.",
    href: "/financeiro/ponto-equilibrio",
    requiredPermission: "finance:view",
  },
  {
    id: "ads-coupon-simulator",
    badge: "Calculadora",
    badgeTone: "indigo",
    title: "Simulador de Anúncios (Ads) e Cupom da Loja",
    description:
      "Teste descontos de cupom e gastos com divulgação antes de anunciar, vendo o limite seguro de investimento sem comprometer o seu lucro.",
    href: "/calculadora",
    requiredPermission: "calculator:simulate_ads",
  },
  {
    id: "price-cost-history",
    badge: "Histórico",
    badgeTone: "sky",
    title: "Histórico de custos e preços por produto",
    description:
      "Veja em gráfico e em linha do tempo quando e como o custo ou o preço de venda de cada item mudou, facilitando revisões e negociações.",
    href: "/precificacao/historico",
    requiredPermission: "history:view",
  },
  {
    id: "user-manual-and-help",
    badge: "Ajuda",
    badgeTone: "slate",
    title: "Manual de Uso completo e ajuda rápida (?)",
    description:
      "Consulte guias passo a passo em português simples sobre todas as áreas do sistema. O botão (?) no topo leva você direto à explicação da tela em que estiver.",
    href: "/manual",
    requiredPermission: "manual:view",
  },
  {
    id: "everyday-ergonomics",
    badge: "Dia a dia",
    badgeTone: "sky",
    title: "Navegação mais rápida e confortável no dia a dia",
    description:
      "Use a busca rápida (Ctrl+K) para ir a qualquer tela, recolha o menu lateral para ganhar espaço e navegue pela Calculadora usando as setas do teclado e Enter.",
    href: "/calculadora",
    requiredPermission: "calculator:view",
  },
  {
    id: "extra-parameters-and-access",
    badge: "Configurações",
    badgeTone: "emerald",
    title: "Mais opções de configuração e controle de acessos",
    description:
      "Ajuste regras do sistema sem depender de alterações manuais e defina com clareza o que cada membro da equipe pode visualizar ou editar nos novos recursos.",
    href: "/parametros",
    requiredPermission: "parameters:view",
  },
];

const PREVIOUS_RELEASE_2026_12_17_ITEMS: readonly WhatsNewItem[] = [
  {
    id: "mercadolivre-integration",
    badge: "Integrações",
    badgeTone: "amber",
    isBeta: true,
    title: "Conexão direta com o Mercado Livre",
    description:
      "Conecte sua conta do Mercado Livre com segurança, puxe seus anúncios vinculados automaticamente pelo código do produto e atualize preços e quantidades em poucos cliques.",
    href: "/integracoes/mercadolivre",
    requiredPermission: "integrations:view",
  },
  {
    id: "inventory-management",
    badge: "Estoque",
    badgeTone: "amber",
    isBeta: true,
    title: "Controle de Estoque em mais de um depósito",
    description:
      "Acompanhe saldos por depósito, veja o disponível real de kits considerando cada peça, reserve uma margem de segurança e ligue ou desligue o módulo quando quiser em Parâmetros.",
    href: "/estoque",
    requiredPermission: "inventory:view",
  },
  {
    id: "inventory-spreadsheet-import",
    badge: "Estoque",
    badgeTone: "amber",
    isBeta: true,
    title: "Importação de Estoque por planilha",
    description:
      "Baixe o modelo pronto, confira uma prévia antes de confirmar e atualize saldos ou registre entradas de compras de uma só vez.",
    href: "/estoque",
    requiredPermission: "inventory:import",
  },
  {
    id: "ai-copilot",
    badge: "Assistente",
    badgeTone: "violet",
    title: "Assistente Inteligente de Precificação",
    description:
      "Tire dúvidas sobre seus produtos, lucros e estoque usando dados reais do seu catálogo e receba resumos práticos para apoiar suas decisões.",
    href: "/ia",
    requiredPermission: "ai:use",
  },
  {
    id: "variable-fee-tables",
    badge: "Taxas",
    badgeTone: "emerald",
    title: "Taxas por faixa de preço",
    description:
      "Configure comissões e tarifas fixas que mudam conforme o valor do produto, já com modelos prontos para Shopee 2026 e TikTok Shop.",
    href: "/plataformas",
    requiredPermission: "platforms:view",
  },
  {
    id: "stability-and-ux",
    badge: "Melhorias",
    badgeTone: "sky",
    title: "Mais rapidez e visual ajustado na Calculadora",
    description:
      "Deixamos o sistema mais estável no dia a dia e alinhamos os campos de Taxa e Comissão na Calculadora para facilitar a leitura.",
    href: "/calculadora",
    requiredPermission: "calculator:view",
  },
];

export const RELEASE_HISTORY: readonly WhatsNewRelease[] = [
  {
    id: LATEST_RELEASE_ID,
    dateLabel: LATEST_RELEASE_DATE_LABEL,
    headline:
      "Mais lucro nos preços, contagem pelo celular, análise financeira e ajuda integrada.",
    items: LATEST_RELEASE_ITEMS,
  },
  {
    id: "2026-12-17",
    dateLabel: "17/12/2026",
    headline:
      "Conexão com Mercado Livre, controle de estoque, assistente inteligente e taxas por faixa.",
    items: PREVIOUS_RELEASE_2026_12_17_ITEMS,
  },
];

export function getWhatsNewStorageKey(
  userId: string,
  releaseId = LATEST_RELEASE_ID
): string {
  return `precificahub:whats-new:${releaseId}:${userId}`;
}

export function shouldAutoOpenWhatsNew(storedValue: string | null): boolean {
  return storedValue !== "dismissed";
}
