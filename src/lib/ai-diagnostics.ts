import type { ProductStockSummaryDTO } from "./inventory";
import type { ManagerReportData } from "./manager-reports";
import {
  summarizePriceCliffOpportunities,
  type PriceCliffOpportunity,
} from "./price-cliff-optimizer";

export type AiFindingSeverity = "critical" | "warning" | "opportunity";

export interface AiDiagnosticFinding {
  id: string;
  severity: AiFindingSeverity;
  category: "margin" | "competition" | "tax_cliff" | "catalog" | "inventory";
  title: string;
  description: string;
  metricValue?: string;
  href: string;
  actionLabel: string;
}

export interface DeterministicDiagnosticsResult {
  score: number;
  summaryText: string;
  findings: AiDiagnosticFinding[];
  counts: {
    critical: number;
    warning: number;
    opportunity: number;
  };
}

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/**
 * Motor determinístico de diagnóstico executivo:
 * Funciona sempre (mesmo sem chave de LLM configurada) e também alimenta o LLM
 * com fatos contábeis exatos do sistema.
 */
export function buildDeterministicDiagnostics(input: {
  report: ManagerReportData;
  stockSummaries?: readonly ProductStockSummaryDTO[];
  priceCliffOpportunities?: readonly PriceCliffOpportunity[];
  enableInventoryManagement: boolean;
}): DeterministicDiagnosticsResult {
  const {
    report,
    stockSummaries = [],
    priceCliffOpportunities = [],
    enableInventoryManagement,
  } = input;
  const findings: AiDiagnosticFinding[] = [];

  // 1. Prejuízos reais (Lucro Líq < 0)
  const lossRows = report.productRows
    .filter((r) => r.netProfit < 0)
    .sort((a, b) => a.netProfit - b.netProfit);

  if (lossRows.length > 0) {
    const worst = lossRows[0];
    findings.push({
      id: "diag-loss-rows",
      severity: "critical",
      category: "margin",
      title: `${lossRows.length} preço(s) operando no prejuízo`,
      description: `Pior caso: ${worst.sku} em ${worst.platformName} com lucro líquido de ${formatBrl(worst.netProfit)} (${worst.profitMarginPercent.toFixed(1)}%).`,
      metricValue: formatBrl(worst.netProfit),
      href: "/relatorios?tab=produtos&status=negative",
      actionLabel: "Revisar itens em prejuízo",
    });
  }

  // 2. Margem abaixo da margem mínima cadastrada no SKU
  const belowMinRows = report.productRows.filter((r) => r.belowMinMargin);
  if (belowMinRows.length > 0) {
    const sample = belowMinRows[0];
    findings.push({
      id: "diag-below-min-margin",
      severity: "warning",
      category: "margin",
      title: `${belowMinRows.length} preço(s) abaixo da margem mínima do SKU`,
      description: `Exemplo: ${sample.sku} em ${sample.platformName} está com ${sample.profitMarginPercent.toFixed(1)}% (piso configurado: ${sample.minMarginPercent?.toFixed(1)}%).`,
      metricValue: `${belowMinRows.length} item(ns)`,
      href: "/precificacao/matriz",
      actionLabel: "Abrir Matriz Comparativa",
    });
  }

  // 3. Acima do preço do concorrente
  const aboveCompRows = report.productRows.filter((r) => r.aboveCompetitor);
  if (aboveCompRows.length > 0) {
    const sample = aboveCompRows[0];
    findings.push({
      id: "diag-above-competitor",
      severity: "warning",
      category: "competition",
      title: `${aboveCompRows.length} anúncio(s) acima do preço do concorrente`,
      description: `${sample.sku} (${sample.platformName}) está a ${formatBrl(sample.salePrice)} contra ${formatBrl(sample.competitorPrice ?? 0)} da concorrência.`,
      metricValue: `${aboveCompRows.length} item(ns)`,
      href: "/precificacao/matriz",
      actionLabel: "Comparar canais",
    });
  }

  // 4. Oportunidades reais em degraus de taxa ou frete (Shopee, ML, TikTok etc.)
  if (priceCliffOpportunities.length > 0) {
    const cliffSummary = summarizePriceCliffOpportunities(
      priceCliffOpportunities
    );
    const best = cliffSummary.bestOpportunity!;
    const title =
      cliffSummary.lowerPriceCount > 0 && cliffSummary.raisePriceCount === 0
        ? `${cliffSummary.lowerPriceCount} produto(s) lucram mais vendendo mais barato`
        : cliffSummary.raisePriceCount > 0 && cliffSummary.lowerPriceCount === 0
          ? `${cliffSummary.raisePriceCount} oportunidade(s) de lucro subindo preço em degrau`
          : `${cliffSummary.totalCount} oportunidade(s) em degraus de taxa/frete`;

    findings.push({
      id: "diag-tax-cliff",
      severity: "opportunity",
      category: "tax_cliff",
      title,
      description: `Melhor caso: ${best.sku} (${best.platformName}) de ${formatBrl(best.currentPrice)} → ${formatBrl(best.suggestedPrice)}. ${best.reason}`,
      metricValue: `+${formatBrl(best.netProfitGain)}/un`,
      href: "/ia?tab=otimizador",
      actionLabel: "Abrir Otimizador de Degraus",
    });
  }

  // 5. Condições comerciais expiradas ou prestes a vencer
  if (
    report.summary.expiredNegotiationsCount > 0 ||
    report.summary.expiringNegotiationsCount > 0
  ) {
    findings.push({
      id: "diag-negotiations",
      severity:
        report.summary.expiredNegotiationsCount > 0 ? "warning" : "opportunity",
      category: "catalog",
      title: `${report.summary.expiredNegotiationsCount} condição(ões) expirada(s) e ${report.summary.expiringNegotiationsCount} vencendo`,
      description:
        "Condições comerciais vencidas devolvem o produto ao custo cheio e podem zerar margens nas tabelas salvas.",
      href: "/produtos/negociacoes",
      actionLabel: "Renovar Condições",
    });
  }

  // 6. Catálogo sem custo ou cobertura incompleta
  if (report.summary.productsZeroCostCount > 0) {
    findings.push({
      id: "diag-zero-cost",
      severity: "warning",
      category: "catalog",
      title: `${report.summary.productsZeroCostCount} produto(s) com custo zerado`,
      description:
        "Itens sem preço de custo distorcem a margem média da operação.",
      href: "/produtos",
      actionLabel: "Corrigir custos",
    });
  }

  // 7. Estoque (apenas se o módulo estiver habilitado nos Parâmetros)
  if (enableInventoryManagement && stockSummaries.length > 0) {
    const outOfStock = stockSummaries.filter((s) => s.status === "out_of_stock");
    const lowStock = stockSummaries.filter((s) => s.status === "low_stock");

    if (outOfStock.length > 0) {
      findings.push({
        id: "diag-out-of-stock",
        severity: "critical",
        category: "inventory",
        title: `${outOfStock.length} SKU(s) sem estoque disponível`,
        description: `Exemplos: ${outOfStock.slice(0, 3).map((s) => s.sku).join(", ")}. Pause anúncios ou registre reposição para evitar rupturas.`,
        metricValue: `${outOfStock.length} SKU(s)`,
        href: "/estoque",
        actionLabel: "Gerenciar Estoque",
      });
    }

    if (lowStock.length > 0) {
      findings.push({
        id: "diag-low-stock",
        severity: "warning",
        category: "inventory",
        title: `${lowStock.length} SKU(s) abaixo do estoque mínimo`,
        description: `Exemplos: ${lowStock.slice(0, 3).map((s) => `${s.sku} (${s.available} un.)`).join(", ")}. Evite campanhas agressivas antes de repor.`,
        metricValue: `${lowStock.length} SKU(s)`,
        href: "/estoque",
        actionLabel: "Ver reposição",
      });
    }
  }

  const order: Record<AiFindingSeverity, number> = {
    critical: 0,
    warning: 1,
    opportunity: 2,
  };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);

  const criticalCount = findings.filter((f) => f.severity === "critical").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;
  const opportunityCount = findings.filter(
    (f) => f.severity === "opportunity"
  ).length;

  let score = 100;
  score -= Math.min(45, criticalCount * 18);
  score -= Math.min(30, warningCount * 8);
  score = Math.max(10, Math.min(100, score));

  const summaryText =
    findings.length === 0
      ? `Operação saudável (nota ${score}/100): nenhum prejuízo, condição expirada ou alerta crítico encontrado nos preços salvos.`
      : `Saúde comercial ${score}/100 — ${criticalCount} ponto(s) crítico(s), ${warningCount} atenção(ões) e ${opportunityCount} oportunidade(s) identificada(s). Margem líquida média atual: ${report.summary.averageNetMarginPercent.toFixed(1)}%.`;

  return {
    score,
    summaryText,
    findings,
    counts: {
      critical: criticalCount,
      warning: warningCount,
      opportunity: opportunityCount,
    },
  };
}
