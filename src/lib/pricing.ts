import {
  resolveFeeForPrice,
  type FeeTableCalculationInput,
} from "./fees";
import {
  findShippingCost,
  type ShippingRuleLike,
  type ShippingTableMetaLike,
} from "./shipping";
import type {
  PriceRoundingMode,
  PricingCalculationMode,
  TaxBaseMode,
  VolumetricConfig,
} from "./system-parameters-shared";

export type AdjustmentMode = "fixed" | "percent";

export interface PricingCalculationInput {
  costPrice: number;
  salePrice: number;
  commissionRate: number;
  fixedFee: number;
  feeTable?: FeeTableCalculationInput | null;
  freight: number;
  taxRateOnCost?: number;
  taxBaseMode?: TaxBaseMode;
  otherAdditions?: number;
  otherAdditionsType?: AdjustmentMode;
  otherDiscounts?: number;
  otherDiscountsType?: AdjustmentMode;
  adsRatePercent?: number;
  couponValue?: number;
  couponType?: AdjustmentMode;
}

export interface PricingCalculationResult {
  costPrice: number;
  salePrice: number;
  feeValue: number;
  freightValue: number;
  otherAdditionsValue: number;
  otherDiscountsValue: number;
  adsValue: number;
  couponDiscountValue: number;
  grossProfit: number;
  taxOnCostValue: number;
  netProfit: number;
  profitMarginPercent: number;
  markupPercent: number;
  markupFactor: number;
  maxBreakEvenAcosPercent: number;
  minBreakEvenRoas: number | null;
}

export interface SuggestSalePriceBaseInput {
  costPrice: number;
  commissionRate: number;
  fixedFee: number;
  feeTable?: FeeTableCalculationInput | null;
  taxRateOnCost?: number;
  taxBaseMode?: TaxBaseMode;
  otherAdditions?: number;
  otherAdditionsType?: AdjustmentMode;
  otherDiscounts?: number;
  otherDiscountsType?: AdjustmentMode;
  adsRatePercent?: number;
  couponValue?: number;
  couponType?: AdjustmentMode;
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

function ceil2(value: number): number {
  return Number((Math.ceil((value - 1e-9) * 100) / 100).toFixed(2));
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
    salePrice > 0
      ? input.feeTable
        ? resolveFeeForPrice(input.feeTable, salePrice, {
            commissionRate,
            fixedFee,
          }).totalFeeValue
        : round2(salePrice * (commissionRate / 100) + fixedFee)
      : 0;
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
  const adsRatePercent = Math.max(
    0,
    Math.min(100, Number(input.adsRatePercent) || 0)
  );
  const adsValue =
    salePrice > 0 && adsRatePercent > 0
      ? round2(salePrice * (adsRatePercent / 100))
      : 0;
  const couponDiscountValue = resolveAdjustmentAmount(
    salePrice,
    input.couponValue,
    input.couponType ?? "fixed"
  );

  const grossProfit = round2(
    salePrice -
      costPrice -
      feeValue -
      freightValue -
      otherAdditionsValue -
      otherDiscountsValue -
      adsValue -
      couponDiscountValue
  );
  const taxBaseMode = input.taxBaseMode ?? "cost";
  const taxOnCostValue =
    taxBaseMode === "sale"
      ? salePrice > 0
        ? round2(salePrice * (taxRateOnCost / 100))
        : 0
      : round2(costPrice * (taxRateOnCost / 100));
  const netProfit = round2(grossProfit - taxOnCostValue);
  const profitMarginPercent =
    salePrice > 0 ? round2((netProfit / salePrice) * 100) : 0;
  const markupPercent =
    costPrice > 0 && salePrice > 0 ? round2((netProfit / costPrice) * 100) : 0;
  const markupFactor =
    costPrice > 0 && salePrice > 0 ? round2(salePrice / costPrice) : 0;
  const netProfitBeforeAds = round2(netProfit + adsValue);
  const maxBreakEvenAcosPercent =
    salePrice > 0 && netProfitBeforeAds > 0
      ? round2((netProfitBeforeAds / salePrice) * 100)
      : 0;
  const minBreakEvenRoas =
    maxBreakEvenAcosPercent > 0 ? round2(100 / maxBreakEvenAcosPercent) : null;

  return {
    costPrice,
    salePrice,
    feeValue,
    freightValue,
    otherAdditionsValue,
    otherDiscountsValue,
    adsValue,
    couponDiscountValue,
    grossProfit,
    taxOnCostValue,
    netProfit,
    profitMarginPercent,
    markupPercent,
    markupFactor,
    maxBreakEvenAcosPercent,
    minBreakEvenRoas,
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
  const adsRate = Math.max(0, Math.min(100, Number(input.adsRatePercent) || 0));
  const couponAmt = Math.max(0, Number(input.couponValue) || 0);
  const couponMode = input.couponType ?? "fixed";

  const extraPercentRate =
    (addMode === "percent" ? addAmt : 0) +
    (discMode === "percent" ? discAmt : 0) +
    adsRate +
    (couponMode === "percent" ? couponAmt : 0);
  const extraFixedValue =
    (addMode === "fixed" ? addAmt : 0) +
    (discMode === "fixed" ? discAmt : 0) +
    (couponMode === "fixed" ? couponAmt : 0);

  const taxBaseMode = input.taxBaseMode ?? "cost";
  const taxPercentOnCost = taxBaseMode === "cost" ? taxRateOnCost : 0;
  const taxPercentOnSale = taxBaseMode === "sale" ? taxRateOnCost : 0;

  const costMultiplier =
    input.pricingMode === "markup_net"
      ? 1 + taxPercentOnCost / 100 + targetValue / 100
      : 1 + taxPercentOnCost / 100;

  const resolveFreightAt = (price: number, fallbackValue: number): number => {
    if (input.resolveFreight) {
      const resolved = input.resolveFreight(price);
      if (resolved !== null) {
        return resolved;
      }
    } else if (input.shippingTable) {
      const lookup = findShippingCost(
        input.shippingTable.meta,
        input.shippingTable.rules,
        {
          price,
          weightKg: input.shippingTable.weightKg,
          widthCm: input.shippingTable.widthCm,
          lengthCm: input.shippingTable.lengthCm,
          heightCm: input.shippingTable.heightCm,
          useVolumetricWeight: input.volumetricConfig?.useVolumetricWeight,
          volumetricDivisor: input.volumetricConfig?.volumetricDivisor,
        }
      );

      if (lookup.matched && lookup.finalCost !== null) {
        return lookup.finalCost;
      }
    }

    return fallbackValue;
  };

  const hasDynamicFreight = Boolean(input.resolveFreight || input.shippingTable);

  if (input.feeTable) {
    const feeTable = input.feeTable;
    const sortedRules =
      feeTable.rules.length > 0
        ? [...feeTable.rules].sort((a, b) => a.priceMin - b.priceMin)
        : [{ priceMin: 0, priceMax: null, commissionRate, fixedFee }];

    const tableExtraRate = Math.max(0, Number(feeTable.meta.extraPercentRate) || 0);
    const tableExtraCap =
      feeTable.meta.extraPercentMaxCap !== null &&
      feeTable.meta.extraPercentMaxCap !== undefined
        ? Math.max(0, Number(feeTable.meta.extraPercentMaxCap) || 0)
        : null;
    const halfBelow =
      feeTable.meta.fixedFeeHalfPriceBelow !== null &&
      feeTable.meta.fixedFeeHalfPriceBelow !== undefined
        ? Math.max(0, Number(feeTable.meta.fixedFeeHalfPriceBelow) || 0)
        : null;

    const candidateSet = new Set<number>();

    const pushCandidate = (raw: number) => {
      if (!Number.isFinite(raw) || raw <= 0) return;
      const base = ceil2(raw);
      const rounded = applyPriceRounding(base, roundingMode);
      if (rounded > 0) candidateSet.add(rounded);
      const nudged = applyPriceRounding(round2(base + 0.01), roundingMode);
      if (nudged > 0) candidateSet.add(nudged);
    };

    const solveLinearRegime = (
      effCommissionRate: number,
      effFixedFee: number,
      initialPriceHint: number
    ) => {
      const denom =
        input.pricingMode === "markup_net"
          ? 1 -
            effCommissionRate / 100 -
            extraPercentRate / 100 -
            taxPercentOnSale / 100
          : 1 -
            effCommissionRate / 100 -
            extraPercentRate / 100 -
            taxPercentOnSale / 100 -
            targetValue / 100;

      if (denom <= 0.0001) return;
      if (costMultiplier <= 0 && effFixedFee <= 0 && extraFixedValue <= 0) {
        return;
      }

      let freight = Math.max(0, Number(input.fallbackFreight) || 0);
      if (hasDynamicFreight) {
        freight = resolveFreightAt(Math.max(1, initialPriceHint), freight);
      }

      const calcFromFreight = (currentFreight: number) =>
        ceil2(
          (costPrice * costMultiplier +
            effFixedFee +
            currentFreight +
            extraFixedValue) /
            denom
        );

      let candidatePrice = calcFromFreight(freight);
      if (hasDynamicFreight) {
        for (let step = 0; step < 8; step += 1) {
          freight = resolveFreightAt(candidatePrice, freight);
          const nextPrice = calcFromFreight(freight);
          if (Math.abs(nextPrice - candidatePrice) < 0.01) {
            candidatePrice = nextPrice;
            break;
          }
          candidatePrice = nextPrice;
        }
      }

      pushCandidate(candidatePrice);
    };

    for (const rule of sortedRules) {
      const ruleMin = Math.max(0, Number(rule.priceMin) || 0);
      const rComm = Math.max(0, Number(rule.commissionRate) || 0);
      const rFixed = Math.max(0, Number(rule.fixedFee) || 0);

      if (ruleMin > 0) {
        pushCandidate(ruleMin);
      }

      solveLinearRegime(rComm + tableExtraRate, rFixed, ruleMin);
      if (tableExtraRate > 0 && tableExtraCap !== null) {
        solveLinearRegime(rComm, rFixed + tableExtraCap, ruleMin);
      }
      if (halfBelow !== null && halfBelow > 0 && ruleMin < halfBelow) {
        solveLinearRegime(rComm + 50 + tableExtraRate, 0, Math.min(ruleMin, 1));
        if (tableExtraRate > 0 && tableExtraCap !== null) {
          solveLinearRegime(rComm + 50, tableExtraCap, Math.min(ruleMin, 1));
        }
      }
    }

    const sortedCandidates = Array.from(candidateSet).sort((a, b) => a - b);
    const defaultFreight = Math.max(0, Number(input.fallbackFreight) || 0);

    for (const candidatePrice of sortedCandidates) {
      const freight = hasDynamicFreight
        ? resolveFreightAt(candidatePrice, defaultFreight)
        : defaultFreight;

      const calc = calculatePricingRow({
        costPrice,
        salePrice: candidatePrice,
        commissionRate,
        fixedFee,
        feeTable,
        freight,
        taxRateOnCost,
        taxBaseMode,
        otherAdditions: input.otherAdditions,
        otherAdditionsType: input.otherAdditionsType,
        otherDiscounts: input.otherDiscounts,
        otherDiscountsType: input.otherDiscountsType,
      });

      const meetsTarget =
        input.pricingMode === "markup_net"
          ? costPrice > 0
            ? calc.markupPercent >= targetValue - 0.05
            : calc.netProfit >= -0.01
          : calc.profitMarginPercent >= targetValue - 0.05;

      if (meetsTarget) {
        return candidatePrice;
      }
    }

    return null;
  }

  const denominator =
    input.pricingMode === "markup_net"
      ? 1 -
        commissionRate / 100 -
        extraPercentRate / 100 -
        taxPercentOnSale / 100
      : 1 -
        commissionRate / 100 -
        extraPercentRate / 100 -
        taxPercentOnSale / 100 -
        targetValue / 100;

  if (denominator <= 0.0001) {
    return null;
  }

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

  if (hasDynamicFreight) {
    for (let step = 0; step < 8; step += 1) {
      freight = resolveFreightAt(candidatePrice, freight);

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
