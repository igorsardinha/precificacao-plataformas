export type PricingCalculationMode = "margin" | "markup_net" | "markup_factor";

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
  updatedAt: string;
}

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
