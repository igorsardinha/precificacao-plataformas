import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type {
  PlatformReportMetric,
  ProductPlatformReportRow,
} from "./manager-reports";
import type { PriceCliffOpportunity } from "./price-cliff-optimizer";
import { normalizeAiModel } from "./system-parameters-shared";

export type ActiveAiProvider = "google_direct" | "ai_gateway" | "none";

export interface AiProviderStatus {
  configured: boolean;
  provider: ActiveAiProvider;
  label: string;
}

const GOOGLE_MODEL_NAME_ALIASES: Record<string, string> = {
  "gemini-3-flash": "gemini-3-flash-preview",
};

export function extractGoogleModelName(model?: string | null): string {
  const normalized = normalizeAiModel(model);
  if (normalized.startsWith("google/")) {
    const rawName = normalized.slice("google/".length);
    return GOOGLE_MODEL_NAME_ALIASES[rawName] ?? rawName;
  }
  return "gemini-2.5-flash";
}

export function detectAiProvider(
  env: Record<string, string | undefined> = process.env
): AiProviderStatus {
  const directGoogleKey =
    env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || env.GEMINI_API_KEY?.trim();
  if (directGoogleKey) {
    return {
      configured: true,
      provider: "google_direct",
      label: "Google Gemini (API Key gratuita)",
    };
  }

  const gatewayAuth =
    env.AI_GATEWAY_API_KEY?.trim() || env.VERCEL_OIDC_TOKEN?.trim();
  if (gatewayAuth) {
    return {
      configured: true,
      provider: "ai_gateway",
      label: "Vercel AI Gateway",
    };
  }

  return {
    configured: false,
    provider: "none",
    label: "Modo Diagnóstico local",
  };
}

export function isAiGatewayConfigured(): boolean {
  return detectAiProvider().configured;
}

export function resolveAiModelId(model?: string | null): string {
  const status = detectAiProvider();
  if (status.provider === "google_direct") {
    return extractGoogleModelName(model);
  }
  return normalizeAiModel(model);
}

export function resolveLanguageModel(model?: string | null) {
  const status = detectAiProvider();
  if (status.provider === "google_direct") {
    const apiKey =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      "";
    const google = createGoogleGenerativeAI({ apiKey });
    return google(extractGoogleModelName(model));
  }
  return normalizeAiModel(model);
}

/**
 * Compacta métricas de plataforma para o LLM removendo campos pesados/visuais
 * (como `platformLogoDataUrl` em base64, que explode tokens rapidamente).
 */
export function compactPlatformMetricsForAi(
  metrics: readonly PlatformReportMetric[]
) {
  return metrics.map((m) => ({
    platformName: m.platformName,
    active: m.active,
    commissionRate: m.commissionRate,
    fixedFee: m.fixedFee,
    pricedCount: m.pricedCount,
    unpricedCount: m.unpricedCount,
    averageSalePrice: m.averageSalePrice,
    averageCost: m.averageCost,
    averageFee: m.averageFee,
    averageFreight: m.averageFreight,
    averageNetProfit: m.averageNetProfit,
    averageMarginPercent: m.averageMarginPercent,
    minMarginPercent: m.minMarginPercent,
    maxMarginPercent: m.maxMarginPercent,
    negativeProfitCount: m.negativeProfitCount,
    lowMarginCount: m.lowMarginCount,
    healthyCount: m.healthyCount,
  }));
}

/**
 * Compacta linhas de produto/plataforma para o LLM removendo logos base64
 * e metadados de interface desnecessários para o raciocínio numérico.
 */
export function compactProductRowsForAi(
  rows: readonly ProductPlatformReportRow[]
) {
  return rows.map((r) => ({
    sku: r.sku,
    ean: r.ean,
    productName: r.productName,
    brand: r.brand,
    platformName: r.platformName,
    costPrice: r.costPrice,
    salePrice: r.salePrice,
    feeValue: r.feeValue,
    freightValue: r.freightValue,
    grossProfit: r.grossProfit,
    netProfit: r.netProfit,
    profitMarginPercent: r.profitMarginPercent,
    markupPercent: r.markupPercent,
    competitorPrice: r.competitorPrice,
    minMarginPercent: r.minMarginPercent,
    aboveCompetitor: r.aboveCompetitor,
    belowMinMargin: r.belowMinMargin,
    status: r.status,
  }));
}

/**
 * Compacta oportunidades de degrau de preço para o LLM removendo campos de UI.
 */
export function compactPriceCliffOpportunitiesForAi(
  opportunities: readonly PriceCliffOpportunity[]
) {
  return opportunities.map((opp) => ({
    sku: opp.sku,
    productName: opp.productName,
    platformName: opp.platformName,
    sourceLabel: opp.sourceLabel,
    feeTableName: opp.feeTableName,
    shippingTableName: opp.shippingTableName,
    direction: opp.direction,
    trigger: opp.trigger,
    currentPrice: opp.currentPrice,
    suggestedPrice: opp.suggestedPrice,
    priceDelta: opp.priceDelta,
    currentNetProfit: opp.currentNetProfit,
    suggestedNetProfit: opp.suggestedNetProfit,
    netProfitGain: opp.netProfitGain,
    currentMarginPercent: opp.currentMarginPercent,
    suggestedMarginPercent: opp.suggestedMarginPercent,
    breakEvenAbovePrice: opp.breakEvenAbovePrice,
    reason: opp.reason,
  }));
}

/**
 * Traduz erros comuns de provedores LLM (cota/rate limit e modelo inválido)
 * em mensagens claras em português para o usuário final.
 */
export function formatAiStreamErrorMessage(error: unknown): string {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes("quota") ||
    lower.includes("rate-limit") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted") ||
    lower.includes("429")
  ) {
    return "Limite temporário de tokens/cota da API de IA atingido. Aguarde cerca de 40 segundos e tente novamente — ou troque para o modelo Gemini 2.5 Flash-Lite em Parâmetros → Inteligência Artificial para maior cota gratuita.";
  }

  if (lower.includes("not found") || lower.includes("is not supported")) {
    return "O modelo de IA configurado não está disponível nesta chave/versão da API. Acesse Parâmetros → Inteligência Artificial e selecione Gemini 2.5 Flash ou Gemini 2.5 Flash-Lite.";
  }

  return "Não foi possível concluir a resposta do Copiloto IA. Tente novamente em instantes.";
}
