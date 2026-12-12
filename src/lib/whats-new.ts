import type { PermissionCode } from "./permissions";

export const LATEST_RELEASE_ID = "2026-12-12";
export const LATEST_RELEASE_DATE_LABEL = "12/12/2026";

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
  title: string;
  description: string;
  href?: string;
  requiredPermission?: PermissionCode;
}

export const LATEST_RELEASE_ITEMS: readonly WhatsNewItem[] = [
  {
    id: "system-parameters",
    badge: "Novo",
    badgeTone: "indigo",
    title: "Tela de Parâmetros do Sistema",
    description:
      "Configure globalmente se usa frete cubado (e divisor 6000/5000/3333), modo padrão de cálculo, arredondamento psicológico (,90 / ,99 / 0,10 / 0,50), imposto padrão, limite de margem baixa, aviso de vencimento e itens por página.",
    href: "/parametros",
    requiredPermission: "parameters:view",
  },
  {
    id: "margin-markup",
    badge: "Precificação",
    badgeTone: "emerald",
    title: "Precificação por Margem ou Markup",
    description:
      "Alterne na Calculadora entre Margem (% sobre Venda), Markup Líquido (% sobre Custo, aceitando >100% com convergência de frete) e Markup Multiplicador (x), com coluna MARKUP, exportação analítica e recálculo em 1 clique.",
    href: "/calculadora",
    requiredPermission: "calculator:view",
  },
  {
    id: "shipping-volumetric-override",
    badge: "Frete",
    badgeTone: "sky",
    title: "Controle de Peso Cubado por Tabela de Frete",
    description:
      "Cada tabela de frete pode seguir o padrão global, forçar o uso do peso cubado ou considerar apenas o peso real (com divisor próprio opcional), refletido no simulador e na calculadora.",
    href: "/plataformas",
    requiredPermission: "platforms:view",
  },
  {
    id: "column-visibility",
    badge: "Produtividade",
    badgeTone: "violet",
    title: "Seletor de Colunas nas Tabelas",
    description:
      "Escolha quais colunas visualizar no Cadastro de Produtos e na Calculadora (incluindo colunas extras como Marca, Categoria, Fornecedor, Concorrente e Imposto s/ Custo), com salvamento automático.",
    href: "/produtos",
    requiredPermission: "products:view",
  },
  {
    id: "compact-icon-hints",
    badge: "Visual",
    badgeTone: "amber",
    title: "Botões Compactos com HINT Instantâneo",
    description:
      "Reduzimos o peso visual das barras de ação na Calculadora e demais telas usando botões somente ícone com dica flutuante instantânea ao passar o mouse.",
    href: "/calculadora",
    requiredPermission: "calculator:view",
  },
  {
    id: "parameters-permissions",
    badge: "Segurança",
    badgeTone: "slate",
    title: "Permissões Dedicadas de Configurações e Parâmetros",
    description:
      "Agora é possível liberar separadamente nos Perfis quem pode visualizar ou editar os Parâmetros do Sistema e quem pode acessar a Personalização Visual.",
    href: "/perfis",
    requiredPermission: "roles:view",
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
