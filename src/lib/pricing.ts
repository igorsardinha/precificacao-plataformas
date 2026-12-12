import {
  findShippingCost,
  type ShippingRuleLike,
  type ShippingTableMetaLike,
} from "./shipping";
import type {
  PriceRoundingMode,
  PricingCalculationMode,
  VolumetricConfig,
} from "./system-parameters-shared";

export type AdjustmentMode = "fixed" | "percent";

export interface PricingCalculationInput {
  costPrice: number;
  salePrice: number;
  commissionRate: number;
  fixedFee: number;
  freight: number;
  taxRateOnCost?: number;
  otherAdditions?: number;
  otherAdditionsType?: AdjustmentMode;
  otherDiscounts?: number;
  otherDiscountsType?: AdjustmentMode;
}

export interface PricingCalculationResult {
  costPrice: number;
  salePrice: number;
  feeValue: number;
  freightValue: number;
  otherAdditionsValue: number;
  otherDiscountsValue: number;
  grossProfit: number;
  taxOnCostValue: number;
  netProfit: number;
  profitMarginPercent: number;
  markupPercent: number;
  markupFactor: number;
}

export interface SuggestSalePriceBaseInput {
  costPrice: number;
  commissionRate: number;
  fixedFee: number;
  taxRateOnCost?: number;
  otherAdditions?: number;
  otherAdditionsType?: AdjustmentMode;
  otherDiscounts?: number;
  otherDiscountsType?: AdjustmentMode;
  fallbackFreight?: number;
  roundingMode?: PriceRoundingMode;
  volumetricConfig?: VolumetricConfig;
  resolveFreight?: (candidatePrice: number) => number | null;
  shippingTable?: {
    meta: ShippingTableMetaLike;
    rules: readonly ShippingRuleLike[];
    weightKg: number;
    widthCm: number;
    lengthCm: number;
    heightCm: number;
  } | null;
}

export interface SuggestSalePriceInput extends SuggestSalePriceBaseInput {
  targetMarginPercent: number;
}

export interface SuggestSalePriceUnifiedInput extends SuggestSalePriceBaseInput {
  pricingMode: PricingCalculationMode;
  targetValue: number;
}

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

export function applyPriceRounding(
  price: number,
  mode: PriceRoundingMode = "none"
): number {
  if (!Number.isFinite(price) || price <= 0) {
    return 0;
  }

  switch (mode) {
    case "end_90": {
      const base = Math.floor(price) + 0.9;
      return round2(base + 0.0001 < price ? base + 1 : base);
    }
    case "end_99": {
      const base = Math.floor(price) + 0.99;
      return round2(base + 0.0001 < price ? base + 1 : base);
    }
    case "step_010":
      return round2(Math.ceil((price - 1e-9) * 10) / 10);
    case "step_050":
      return round2(Math.ceil((price - 1e-9) * 2) / 2);
    case "ceil_int":
      return round2(Math.ceil(price - 1e-9));
    case "none":
    default:
      return round2(price);
  }
}

function resolveAdjustmentAmount(
  salePrice: number,
  amount?: number,
  mode: AdjustmentMode = "fixed"
): number {
  if (salePrice <= 0) return 0;
  const numeric = Math.max(0, Number(amount) || 0);
  if (numeric <= 0) return 0;
  return mode === "percent" ? round2(salePrice * (numeric / 100)) : round2(numeric);
}

/**
 * Calcula todos os indicadores da calculadora de precificação:
 * - TAXA = Valor VENDA * (commissionRate / 100) + fixedFee
 * - Outros Acréscimos e Outros Descontos (em R$ ou % sobre Valor VENDA)
 * - L. BRUTO (Pré impostos) = Valor VENDA - Custo - Taxa - Frete - Acréscimos - Descontos
 * - LUCRO LÍQ. = L. BRUTO - (Custo * taxRateOnCost%) [padrão 10%]
 * - % LUCRO (Margem) = (LUCRO LÍQ. / Valor VENDA) * 100
 * - MARKUP % = (LUCRO LÍQ. / Custo) * 100
 * - FATOR MARKUP = Valor VENDA / Custo
 */
export function calculatePricingRow(
  input: PricingCalculationInput
): PricingCalculationResult {
  const costPrice = round2(Math.max(0, Number(input.costPrice) || 0));
  const salePrice = round2(Math.max(0, Number(input.salePrice) || 0));
  const commissionRate = Math.max(0, Number(input.commissionRate) || 0);
  const fixedFee = Math.max(0, Number(input.fixedFee) || 0);
  const taxRateOnCost =
    input.taxRateOnCost !== undefined
      ? Math.max(0, Number(input.taxRateOnCost) || 0)
      : 10;

  const feeValue =
    salePrice > 0 ? round2(salePrice * (commissionRate / 100) + fixedFee) : 0;
  const freightValue =
    salePrice > 0 ? round2(Math.max(0, Number(input.freight) || 0)) : 0;

  const otherAdditionsValue = resolveAdjustmentAmount(
    salePrice,
    input.otherAdditions,
    input.otherAdditionsType ?? "fixed"
  );
  const otherDiscountsValue = resolveAdjustmentAmount(
    salePrice,
    input.otherDiscounts,
    input.otherDiscountsType ?? "fixed"
  );

  const grossProfit = round2(
    salePrice -
      costPrice -
      feeValue -
      freightValue -
      otherAdditionsValue -
      otherDiscountsValue
  );
  const taxOnCostValue = round2(costPrice * (taxRateOnCost / 100));
  const netProfit = round2(grossProfit - taxOnCostValue);
  const profitMarginPercent =
    salePrice > 0 ? round2((netProfit / salePrice) * 100) : 0;
  const markupPercent =
    costPrice > 0 && salePrice > 0 ? round2((netProfit / costPrice) * 100) : 0;
  const markupFactor =
    costPrice > 0 && salePrice > 0 ? round2(salePrice / costPrice) : 0;

  return {
    costPrice,
    salePrice,
    feeValue,
    freightValue,
    otherAdditionsValue,
    otherDiscountsValue,
    grossProfit,
    taxOnCostValue,
    netProfit,
    profitMarginPercent,
    markupPercent,
    markupFactor,
  };
}

/**
 * Sugere o Valor de VENDA conforme o modo escolhido:
 * - margin: atinge margem líquida (% LUCRO sobre Venda)
 * - markup_net: atinge markup líquido (% de lucro líquido sobre Custo, cobrindo taxas/frete/imposto)
 * - markup_factor: aplica multiplicador direto sobre o Custo (Custo * fator)
 */
export function suggestSalePrice(
  input: SuggestSalePriceUnifiedInput
): number | null {
  const costPrice = Math.max(0, Number(input.costPrice) || 0);
  const commissionRate = Math.max(0, Number(input.commissionRate) || 0);
  const fixedFee = Math.max(0, Number(input.fixedFee) || 0);
  const taxRateOnCost =
    input.taxRateOnCost !== undefined
      ? Math.max(0, Number(input.taxRateOnCost) || 0)
      : 10;
  const targetValue = Number(input.targetValue) || 0;
  const roundingMode = input.roundingMode ?? "none";

  if (input.pricingMode === "markup_factor") {
    if (costPrice <= 0 || targetValue <= 0) {
      return null;
    }
    const raw = round2(costPrice * targetValue);
    const rounded = applyPriceRounding(raw, roundingMode);
    return rounded > 0 ? rounded : null;
  }

  const addAmt = Math.max(0, Number(input.otherAdditions) || 0);
  const addMode = input.otherAdditionsType ?? "fixed";
  const discAmt = Math.max(0, Number(input.otherDiscounts) || 0);
  const discMode = input.otherDiscountsType ?? "fixed";

  const extraPercentRate =
    (addMode === "percent" ? addAmt : 0) +
    (discMode === "percent" ? discAmt : 0);
  const extraFixedValue =
    (addMode === "fixed" ? addAmt : 0) + (discMode === "fixed" ? discAmt : 0);

  const denominator =
    input.pricingMode === "markup_net"
      ? 1 - commissionRate / 100 - extraPercentRate / 100
      : 1 -
        commissionRate / 100 -
        extraPercentRate / 100 -
        targetValue / 100;

  if (denominator <= 0.0001) {
    return null;
  }

  const costMultiplier =
    input.pricingMode === "markup_net"
      ? 1 + taxRateOnCost / 100 + targetValue / 100
      : 1 + taxRateOnCost / 100;

  if (costMultiplier <= 0 && fixedFee <= 0 && extraFixedValue <= 0) {
    return null;
  }

  let freight = Math.max(0, Number(input.fallbackFreight) || 0);
  const computeCandidate = (currentFreight: number) =>
    round2(
      (costPrice * costMultiplier +
        fixedFee +
        currentFreight +
        extraFixedValue) /
        denominator
    );

  let candidatePrice = computeCandidate(freight);

  if (input.resolveFreight || input.shippingTable) {
    for (let step = 0; step < 8; step += 1) {
      if (input.resolveFreight) {
        const resolved = input.resolveFreight(candidatePrice);
        if (resolved !== null) {
          freight = resolved;
        }
      } else if (input.shippingTable) {
        const lookup = findShippingCost(
          input.shippingTable.meta,
          input.shippingTable.rules,
          {
            price: candidatePrice,
            weightKg: input.shippingTable.weightKg,
            widthCm: input.shippingTable.widthCm,
            lengthCm: input.shippingTable.lengthCm,
            heightCm: input.shippingTable.heightCm,
            useVolumetricWeight: input.volumetricConfig?.useVolumetricWeight,
            volumetricDivisor: input.volumetricConfig?.volumetricDivisor,
          }
        );

        if (lookup.matched && lookup.finalCost !== null) {
          freight = lookup.finalCost;
        }
      }

      const nextPrice = computeCandidate(freight);
      if (Math.abs(nextPrice - candidatePrice) < 0.01) {
        candidatePrice = nextPrice;
        break;
      }
      candidatePrice = nextPrice;
    }
  }

  const finalPrice = applyPriceRounding(candidatePrice, roundingMode);
  return finalPrice > 0 ? finalPrice : null;
}

/**
 * Sugere o Valor de VENDA para atingir a margem líquida alvo (% LUCRO),
 * convergindo automaticamente com as faixas de preço da tabela de frete.
 */
export function suggestSalePriceForMargin(
  input: SuggestSalePriceInput
): number | null {
  return suggestSalePrice({
    ...input,
    pricingMode: "margin",
    targetValue: input.targetMarginPercent,
  });
}
