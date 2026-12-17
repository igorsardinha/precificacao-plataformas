import type { PermissionCode } from "./permissions";

export const LATEST_RELEASE_ID = "2026-12-17";
export const LATEST_RELEASE_DATE_LABEL = "17/12/2026";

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

export const LATEST_RELEASE_ITEMS: readonly WhatsNewItem[] = [
  {
    id: "mercadolivre-integration",
    badge: "Integrações",
    badgeTone: "amber",
    isBeta: true,
    title: "Integração Mercado Livre (API Oficial)",
    description:
      "Conecte sua conta via OAuth 2.0 + PKCE, sincronize anúncios MLB com vínculo automático por SKU/EAN e publique preços e saldos em lote com 1 clique.",
    href: "/integracoes/mercadolivre",
    requiredPermission: "integrations:view",
  },
  {
    id: "inventory-management",
    badge: "Estoque",
    badgeTone: "amber",
    isBeta: true,
    title: "Gestão de Estoque Multi-Depósito",
    description:
      "Controle saldos por depósito, estoque virtual de kits com baixa automática de componentes, histórico Kardex, buffer de segurança e chave ativa/desativa em Parâmetros.",
    href: "/estoque",
    requiredPermission: "inventory:view",
  },
  {
    id: "inventory-spreadsheet-import",
    badge: "Estoque",
    badgeTone: "amber",
    isBeta: true,
    title: "Importação de Planilha de Estoque",
    description:
      "Baixe o modelo .xlsx/.csv, pré-visualize alterações antes de confirmar e importe saldos (Inventário) ou entradas em lote (Compra com CMP) direto no Kardex.",
    href: "/estoque",
    requiredPermission: "inventory:manage",
  },
  {
    id: "ai-copilot",
    badge: "IA",
    badgeTone: "violet",
    title: "Copiloto de Precificação com IA",
    description:
      "Converse sobre seu catálogo, margens e estoque real, gere diagnósticos executivos automáticos e utilize sua chave gratuita do Google Gemini.",
    href: "/ia",
    requiredPermission: "ai:use",
  },
  {
    id: "variable-fee-tables",
    badge: "Taxas",
    badgeTone: "emerald",
    title: "Taxas Variáveis por Faixa de Preço",
    description:
      "Cadastre comissões e taxas fixas escalonadas por faixa de preço com modelos prontos para Shopee 2026 (CNPJ/CPF) e TikTok Shop na Calculadora, Matriz e Relatórios.",
    href: "/plataformas",
    requiredPermission: "platforms:view",
  },
  {
    id: "stability-and-ux",
    badge: "Melhorias",
    badgeTone: "sky",
    title: "Estabilidade em Nuvem e Alinhamento Visual",
    description:
      "Otimizamos o pool de conexões PostgreSQL em ambiente serverless e corrigimos o alinhamento dos campos de Taxa e Comissão na Calculadora.",
    href: "/calculadora",
    requiredPermission: "calculator:view",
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
