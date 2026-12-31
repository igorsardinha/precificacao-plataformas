export type PricingCalculationMode = "margin" | "markup_net" | "markup_factor";

export type TaxBaseMode = "cost" | "sale";

export type PriceRoundingMode =
  | "none"
  | "end_90"
  | "end_99"
  | "step_010"
  | "step_050"
  | "ceil_int";

export type VolumetricMode = "global" | "enabled" | "disabled";

export interface VolumetricConfig {
  useVolumetricWeight: boolean;
  volumetricDivisor: number;
}

export interface SystemParametersDTO {
  useVolumetricWeight: boolean;
  volumetricDivisor: number;
  defaultPricingMode: PricingCalculationMode;
  defaultTaxRateOnCost: number;
  defaultTargetMargin: number;
  defaultTargetMarkup: number;
  defaultTargetMarkupFactor: number;
  priceRoundingMode: PriceRoundingMode;
  lowMarginThreshold: number;
  negotiationExpiryWarningDays: number;
  defaultPageSize: number;
  enableInventoryManagement: boolean;
  aiModel: string;
  mlAutoSyncStock: boolean;
  taxBaseMode: TaxBaseMode;
  freeShippingMandatoryThreshold: number;
  freeShippingMinCost: number;
  defaultPackagingCost: number;
  blockNegativeMargin: boolean;
  allowNegativeStock: boolean;
  defaultMinStock: number;
  defaultSafetyBuffer: number;
  autoUpdateCostWithCmp: boolean;
  mlMaxPriceDropPercent: number;
  enableAiCopilot: boolean;
  enableMarketplaceIntegrations: boolean;
  auditRetentionDays: number;
  sessionExpirationDays: number;
  forceDefaultPasswordChange: boolean;
  updatedAt: string;
}

export const TAX_BASE_MODE_OPTIONS: Array<{
  value: TaxBaseMode;
  label: string;
  description: string;
}> = [
  {
    value: "cost",
    label: "Sobre o Custo (% s/ Custo)",
    description: "Padrão atual: calcula imposto aplicando o percentual sobre o custo.",
  },
  {
    value: "sale",
    label: "Sobre a Venda (% s/ Faturamento)",
    description: "Calcula imposto aplicando o percentual sobre o preço final de venda.",
  },
];

export const AI_MODEL_OPTIONS: Array<{
  value: string;
  label: string;
  description: string;
}> = [
  {
    value: "google/gemini-2.5-flash",
    label: "Google Gemini 2.5 Flash (Recomendado)",
    description: "Rápido e econômico para consultas, simulações e análises.",
  },
  {
    value: "google/gemini-2.5-flash-lite",
    label: "Google Gemini 2.5 Flash-Lite (Maior cota gratuita)",
    description: "Ideal para uso frequente no plano gratuito com menor consumo.",
  },
  {
    value: "google/gemini-3-flash-preview",
    label: "Google Gemini 3 Flash Preview",
    description: "Nova geração Flash (preview) com raciocínio aprimorado.",
  },
  {
    value: "google/gemini-2.5-pro",
    label: "Google Gemini 2.5 Pro",
    description: "Maior profundidade analítica para diagnósticos complexos.",
  },
  {
    value: "openai/gpt-5.4-mini",
    label: "OpenAI GPT-5.4 Mini",
    description: "Excelente custo-benefício para tool calling estruturado.",
  },
  {
    value: "openai/gpt-5.4",
    label: "OpenAI GPT-5.4",
    description: "Modelo principal de alta precisão analítica.",
  },
  {
    value: "anthropic/claude-haiku-4.5",
    label: "Anthropic Claude Haiku 4.5",
    description: "Respostas rápidas com ótima clareza textual.",
  },
  {
    value: "anthropic/claude-sonnet-4.6",
    label: "Anthropic Claude Sonnet 4.6",
    description: "Raciocínio estratégico avançado para diagnósticos.",
  },
];

export const DEFAULT_SYSTEM_PARAMETERS: SystemParametersDTO = {
  useVolumetricWeight: true,
  volumetricDivisor: 6000,
  defaultPricingMode: "margin",
  defaultTaxRateOnCost: 10,
  defaultTargetMargin: 20,
  defaultTargetMarkup: 50,
  defaultTargetMarkupFactor: 2,
  priceRoundingMode: "none",
  lowMarginThreshold: 15,
  negotiationExpiryWarningDays: 7,
  defaultPageSize: 25,
  enableInventoryManagement: true,
  aiModel: "google/gemini-2.5-flash",
  mlAutoSyncStock: false,
  taxBaseMode: "cost",
  freeShippingMandatoryThreshold: 79,
  freeShippingMinCost: 12.95,
  defaultPackagingCost: 0,
  blockNegativeMargin: false,
  allowNegativeStock: false,
  defaultMinStock: 0,
  defaultSafetyBuffer: 0,
  autoUpdateCostWithCmp: false,
  mlMaxPriceDropPercent: 0,
  enableAiCopilot: true,
  enableMarketplaceIntegrations: true,
  auditRetentionDays: 180,
  sessionExpirationDays: 7,
  forceDefaultPasswordChange: false,
  updatedAt: new Date(0).toISOString(),
};

export const PRICING_MODE_OPTIONS: Array<{
  value: PricingCalculationMode;
  label: string;
  shortLabel: string;
  description: string;
  unitLabel: string;
}> = [
  {
    value: "margin",
    label: "Margem (% sobre Venda)",
    shortLabel: "Margem (%)",
    description:
      "Define o percentual de lucro líquido desejado sobre o preço final de venda.",
    unitLabel: "%",
  },
  {
    value: "markup_net",
    label: "Markup Líquido (% sobre Custo)",
    shortLabel: "Markup Líq. (%)",
    description:
      "Define quanto de lucro líquido (%) deseja ganhar sobre o custo, já cobrindo taxas, frete e impostos.",
    unitLabel: "%",
  },
  {
    value: "markup_factor",
    label: "Markup Multiplicador (x sobre Custo)",
    shortLabel: "Multiplicador (x)",
    description:
      "Aplica um fator multiplicador direto sobre o custo do produto (ex.: 2,20x).",
    unitLabel: "x",
  },
];

export const PRICE_ROUNDING_OPTIONS: Array<{
  value: PriceRoundingMode;
  label: string;
  example: string;
}> = [
  { value: "none", label: "Exato (sem arredondamento)", example: "R$ 84,37" },
  { value: "end_90", label: "Terminar em ,90 (psicológico)", example: "R$ 84,90" },
  { value: "end_99", label: "Terminar em ,99 (psicológico)", example: "R$ 84,99" },
  { value: "step_010", label: "Múltiplo de R$ 0,10 acima", example: "R$ 84,40" },
  { value: "step_050", label: "Múltiplo de R$ 0,50 acima", example: "R$ 84,50" },
  { value: "ceil_int", label: "Inteiro arredondado para cima", example: "R$ 85,00" },
];

export function normalizePricingMode(
  raw?: string | null
): PricingCalculationMode {
  if (raw === "markup_net" || raw === "markup_factor" || raw === "margin") {
    return raw;
  }
  return "margin";
}

export function normalizeTaxBaseMode(raw?: string | null): TaxBaseMode {
  if (raw === "sale" || raw === "cost") {
    return raw;
  }
  return "cost";
}

export function normalizeRoundingMode(raw?: string | null): PriceRoundingMode {
  if (
    raw === "none" ||
    raw === "end_90" ||
    raw === "end_99" ||
    raw === "step_010" ||
    raw === "step_050" ||
    raw === "ceil_int"
  ) {
    return raw;
  }
  return "none";
}

export function normalizeVolumetricMode(raw?: string | null): VolumetricMode {
  if (raw === "global" || raw === "enabled" || raw === "disabled") {
    return raw;
  }
  return "global";
}

const VALID_AI_MODELS = new Set(AI_MODEL_OPTIONS.map((item) => item.value));

const LEGACY_AI_MODEL_ALIASES: Record<string, string> = {
  "google/gemini-3-flash": "google/gemini-3-flash-preview",
};

export function normalizeAiModel(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (trimmed) {
    const resolved = LEGACY_AI_MODEL_ALIASES[trimmed] ?? trimmed;
    if (VALID_AI_MODELS.has(resolved)) {
      return resolved;
    }
  }
  return DEFAULT_SYSTEM_PARAMETERS.aiModel;
}

export function getDefaultTargetForMode(
  params: SystemParametersDTO,
  mode: PricingCalculationMode
): number {
  if (mode === "markup_net") return params.defaultTargetMarkup;
  if (mode === "markup_factor") return params.defaultTargetMarkupFactor;
  return params.defaultTargetMargin;
}

export function formatPricingTargetLabel(
  mode: PricingCalculationMode,
  value: number
): string {
  const formatted = value.toFixed(2).replace(".", ",");
  if (mode === "markup_factor") {
    return `Mult. ${formatted}x`;
  }
  if (mode === "markup_net") {
    return `Markup ${formatted}%`;
  }
  return `Margem ${formatted}%`;
}
