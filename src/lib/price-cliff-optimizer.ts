import {
  resolveFeeForPrice,
  resolveFeeTableForSelection,
  type FeeTableCalculationInput,
} from "./fees";
import type { PlatformWithShippingDTO } from "./manager-reports";
import { calculatePricingRow, type AdjustmentMode } from "./pricing";
import type {
  PricingTableDTO,
  ProductDTO,
  ProductPlatformPriceDTO,
  ShippingTableDTO,
} from "./serializers";
import {
  resolvePlatformShippingCost,
  type FreeShippingOverrides,
} from "./shipping";
import type { TaxBaseMode, VolumetricConfig } from "./system-parameters-shared";

export type PriceCliffDirection = "lower_price" | "raise_price";
export type PriceCliffTrigger = "fee_table" | "shipping_table" | "both";

export interface PriceCliffOpportunity {
  id: string;
  sourceType: "current" | "pricing_table";
  pricingTableId: number | null;
  pricingTableName: string | null;
  sourceLabel: string;
  productId: number;
  sku: string;
  productName: string;
  platformId: number;
  platformName: string;
  platformColor: string;
  feeTableName: string | null;
  shippingTableName: string | null;
  direction: PriceCliffDirection;
  trigger: PriceCliffTrigger;
  currentPrice: number;
  suggestedPrice: number;
  priceDelta: number;
  currentNetProfit: number;
  suggestedNetProfit: number;
  netProfitGain: number;
  currentMarginPercent: number;
  suggestedMarginPercent: number;
  marginGainPoints: number;
  currentFeeValue: number;
  suggestedFeeValue: number;
  currentFreightValue: number;
  suggestedFreightValue: number;
  breakEvenAbovePrice: number | null;
  reason: string;
  href: string;
}

export interface PriceCliffSummary {
  totalCount: number;
  lowerPriceCount: number;
  raisePriceCount: number;
  totalPotentialGainPerUnit: number;
  bestOpportunity: PriceCliffOpportunity | null;
}

export interface AnalyzeSinglePriceCliffInput {
  product: Pick<
    ProductDTO,
    | "id"
    | "sku"
    | "name"
    | "effectiveCostPrice"
    | "weight"
    | "width"
    | "length"
    | "height"
    | "competitorPrice"
  >;
  platform: {
    id: number;
    name: string;
    color: string;
    commissionRate: number;
    fixedFee: number;
  };
  salePrice: number;
  feeTable: FeeTableCalculationInput | null;
  shippingTableStandard: ShippingTableDTO | null;
  shippingTableOptional: ShippingTableDTO | null;
  customFreight?: number | null;
  offerOptionalFreeShipping?: boolean;
  fallbackFreight?: number;
  taxRateOnCost?: number;
  taxBaseMode?: TaxBaseMode;
  otherAdditions?: number;
  otherAdditionsType?: AdjustmentMode;
  otherDiscounts?: number;
  otherDiscountsType?: AdjustmentMode;
  volumetricConfig?: VolumetricConfig;
  freeShippingOverrides?: FreeShippingOverrides;
  sourceType?: "current" | "pricing_table";
  pricingTableId?: number | null;
  pricingTableName?: string | null;
  minProfitGain?: number;
}

export interface FindPriceCliffOpportunitiesInput {
  products: readonly ProductDTO[];
  platforms: readonly PlatformWithShippingDTO[];
  savedPrices: readonly ProductPlatformPriceDTO[];
  pricingTables?: readonly PricingTableDTO[];
  defaultTaxRateOnCost?: number;
  taxBaseMode?: TaxBaseMode;
  volumetricConfig?: VolumetricConfig;
  freeShippingOverrides?: FreeShippingOverrides;
  minProfitGain?: number;
}

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

function ceil2(value: number): number {
  return Number((Math.ceil((value - 1e-9) * 100) / 100).toFixed(2));
}

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function addCandidate(set: Set<number>, rawPrice: number, currentPrice: number) {
  if (!Number.isFinite(rawPrice)) return;
  const price = round2(rawPrice);
  if (price <= 0) return;
  if (Math.abs(price - currentPrice) < 0.01) return;
  set.add(price);
}

function hasFeeRuleChange(
  hasFeeRules: boolean,
  candFee: ReturnType<typeof resolveFeeForPrice> | null,
  curFee: ReturnType<typeof resolveFeeForPrice> | null
): boolean {
  if (!hasFeeRules || !candFee || !curFee) return false;
  if (
    candFee.ruleId !== null &&
    curFee.ruleId !== null &&
    candFee.ruleId !== curFee.ruleId
  ) {
    return true;
  }
  return (
    candFee.priceRangeLabel !== curFee.priceRangeLabel ||
    candFee.fixedFeeCappedByHalfPrice !== curFee.fixedFeeCappedByHalfPrice ||
    candFee.extraFeeCapped !== curFee.extraFeeCapped ||
    Math.abs(candFee.commissionRate - curFee.commissionRate) > 1e-6
  );
}

function resolveTrigger(
  feeCliffChanged: boolean,
  freightCliffChanged: boolean
): PriceCliffTrigger {
  if (feeCliffChanged && freightCliffChanged) return "both";
  if (freightCliffChanged && !feeCliffChanged) return "shipping_table";
  return "fee_table";
}

function triggerLabelPtBr(trigger: PriceCliffTrigger): string {
  if (trigger === "both") return "taxa e frete";
  if (trigger === "shipping_table") return "frete";
  return "taxa";
}

export function analyzeSinglePriceCliff(
  input: AnalyzeSinglePriceCliffInput
): PriceCliffOpportunity | null {
  const salePrice = round2(Math.max(0, Number(input.salePrice) || 0));
  if (salePrice <= 0) return null;

  const hasFeeRules = Boolean(
    input.feeTable && input.feeTable.rules && input.feeTable.rules.length > 0
  );
  const hasCustomFreight =
    input.customFreight !== null && input.customFreight !== undefined;
  const hasShippingTable = Boolean(
    !hasCustomFreight &&
      (input.shippingTableStandard || input.shippingTableOptional)
  );

  if (!hasFeeRules && !hasShippingTable) {
    return null;
  }

  const taxRateOnCost =
    input.taxRateOnCost !== undefined
      ? Math.max(0, Number(input.taxRateOnCost) || 0)
      : 10;
  const taxBaseMode: TaxBaseMode = input.taxBaseMode ?? "cost";
  const fallbackFreight = round2(Math.max(0, Number(input.fallbackFreight) || 0));
  const minProfitGain =
    input.minProfitGain !== undefined
      ? Math.max(0.01, Number(input.minProfitGain) || 0.25)
      : 0.25;
  const offerOptionalFreeShipping = Boolean(input.offerOptionalFreeShipping);
  const sourceType = input.sourceType ?? "current";
  const pricingTableId = input.pricingTableId ?? null;
  const pricingTableName = input.pricingTableName ?? null;
  const sourceLabel =
    sourceType === "pricing_table" && pricingTableName
      ? `Tabela: ${pricingTableName}`
      : "Preço salvo";

  const resolveFreightAt = (price: number): number => {
    if (hasCustomFreight) {
      return round2(Math.max(0, Number(input.customFreight) || 0));
    }
    if (!input.shippingTableStandard && !input.shippingTableOptional) {
      return fallbackFreight;
    }

    const lookup = resolvePlatformShippingCost({
      standardTable: input.shippingTableStandard
        ? {
            meta: input.shippingTableStandard,
            rules: input.shippingTableStandard.rules,
          }
        : null,
      optionalFreeShippingTable: input.shippingTableOptional
        ? {
            meta: input.shippingTableOptional,
            rules: input.shippingTableOptional.rules,
          }
        : null,
      offerOptionalFreeShipping,
      freeShippingOverrides: input.freeShippingOverrides,
      input: {
        price,
        weightKg: input.product.weight,
        widthCm: input.product.width,
        lengthCm: input.product.length,
        heightCm: input.product.height,
        useVolumetricWeight: input.volumetricConfig?.useVolumetricWeight,
        volumetricDivisor: input.volumetricConfig?.volumetricDivisor,
      },
    });

    if (lookup.matched && lookup.finalCost !== null) {
      return round2(lookup.finalCost);
    }

    return fallbackFreight;
  };

  const evaluateAt = (price: number) => {
    const rounded = round2(price);
    const freight = resolveFreightAt(rounded);
    const calc = calculatePricingRow({
      costPrice: input.product.effectiveCostPrice,
      salePrice: rounded,
      commissionRate: input.platform.commissionRate,
      fixedFee: input.platform.fixedFee,
      feeTable: input.feeTable,
      freight,
      taxRateOnCost,
      taxBaseMode,
      otherAdditions: input.otherAdditions,
      otherAdditionsType: input.otherAdditionsType,
      otherDiscounts: input.otherDiscounts,
      otherDiscountsType: input.otherDiscountsType,
    });
    const feeLookup = input.feeTable
      ? resolveFeeForPrice(input.feeTable, rounded, {
          commissionRate: input.platform.commissionRate,
          fixedFee: input.platform.fixedFee,
        })
      : null;

    return { price: rounded, freight, calc, feeLookup };
  };

  const currentEval = evaluateAt(salePrice);
  const currentCalc = currentEval.calc;
  const curFeeLookup = currentEval.feeLookup;

  const candidatePrices = new Set<number>();

  if (input.feeTable && input.feeTable.rules.length > 0) {
    for (const rule of input.feeTable.rules) {
      if (rule.priceMax !== null && rule.priceMax !== undefined && rule.priceMax > 0) {
        addCandidate(candidatePrices, rule.priceMax, salePrice);
      }
      if (rule.priceMin > 0.01) {
        addCandidate(candidatePrices, rule.priceMin - 0.01, salePrice);
        addCandidate(candidatePrices, rule.priceMin, salePrice);
      }
    }

    const halfBelow = input.feeTable.meta.fixedFeeHalfPriceBelow;
    if (halfBelow !== null && halfBelow !== undefined && halfBelow > 0.01) {
      addCandidate(candidatePrices, halfBelow - 0.01, salePrice);
      addCandidate(candidatePrices, halfBelow, salePrice);
    }

    const extraRate = input.feeTable.meta.extraPercentRate;
    const extraCap = input.feeTable.meta.extraPercentMaxCap;
    if (extraRate > 0 && extraCap !== null && extraCap !== undefined && extraCap > 0) {
      addCandidate(candidatePrices, extraCap / (extraRate / 100), salePrice);
    }
  }

  if (hasShippingTable) {
    const tablesToInspect = [
      input.shippingTableStandard,
      input.shippingTableOptional,
    ].filter((t): t is ShippingTableDTO => Boolean(t));

    for (const table of tablesToInspect) {
      for (const rule of table.rules) {
        if (rule.priceMax !== null && rule.priceMax !== undefined && rule.priceMax > 0) {
          addCandidate(candidatePrices, rule.priceMax, salePrice);
        }
        if (rule.priceMin > 0.01) {
          addCandidate(candidatePrices, rule.priceMin - 0.01, salePrice);
          addCandidate(candidatePrices, rule.priceMin, salePrice);
        }
      }

      if (table.capHalfPriceBelow !== null && table.capHalfPriceBelow > 0.01) {
        addCandidate(candidatePrices, table.capHalfPriceBelow - 0.01, salePrice);
      }
    }

    const tableMandatoryFrom =
      input.shippingTableStandard?.freeShippingMandatoryFrom ??
      input.shippingTableOptional?.freeShippingMandatoryFrom ??
      null;
    if (tableMandatoryFrom !== null) {
      const effectiveMandatory =
        input.freeShippingOverrides?.mandatoryThreshold ?? tableMandatoryFrom;
      if (effectiveMandatory > 0.01) {
        addCandidate(candidatePrices, effectiveMandatory - 0.01, salePrice);
        addCandidate(candidatePrices, effectiveMandatory, salePrice);
      }
    }
  }

  if (candidatePrices.size === 0) {
    return null;
  }

  const href = pricingTableId
    ? `/calculadora?tabela=${pricingTableId}`
    : "/calculadora";
  const feeTableName = input.feeTable?.meta.name ?? null;
  const shippingTableName =
    hasCustomFreight
      ? null
      : (input.shippingTableStandard?.name ??
        input.shippingTableOptional?.name ??
        null);
  const idBase = `${sourceType}-${pricingTableId ?? 0}-${input.platform.id}-${input.product.id}-${salePrice.toFixed(2)}`;

  // 1. Busca prioritária: vender mais barato e lucrar MAIS
  const maxLowerDrop = Math.max(50, salePrice * 0.35);
  let bestLower: {
    price: number;
    calc: ReturnType<typeof calculatePricingRow>;
    feeLookup: ReturnType<typeof resolveFeeForPrice> | null;
    netProfitGain: number;
  } | null = null;

  for (const candidatePrice of candidatePrices) {
    if (candidatePrice >= salePrice) continue;
    if (salePrice - candidatePrice > maxLowerDrop + 0.0001) continue;

    const evaluated = evaluateAt(candidatePrice);
    const netProfitGain = round2(
      evaluated.calc.netProfit - currentCalc.netProfit
    );
    if (netProfitGain < minProfitGain) continue;

    if (
      !bestLower ||
      netProfitGain > bestLower.netProfitGain + 0.0001 ||
      (Math.abs(netProfitGain - bestLower.netProfitGain) <= 0.0001 &&
        candidatePrice > bestLower.price)
    ) {
      bestLower = {
        price: candidatePrice,
        calc: evaluated.calc,
        feeLookup: evaluated.feeLookup,
        netProfitGain,
      };
    }
  }

  if (bestLower) {
    const targetProfit = bestLower.calc.netProfit;
    const maxSearchAbove = round2(
      salePrice + Math.max(80, bestLower.netProfitGain * 4)
    );
    let breakEvenAbovePrice: number | null = null;

    let low = salePrice;
    let high = salePrice;
    let foundHigh = false;
    for (let stepPrice = salePrice + 1; stepPrice <= maxSearchAbove + 0.001; stepPrice += 1) {
      const checkPrice = round2(stepPrice);
      const checkProfit = evaluateAt(checkPrice).calc.netProfit;
      if (checkProfit >= targetProfit - 1e-6) {
        high = checkPrice;
        low = round2(Math.max(salePrice, stepPrice - 1));
        foundHigh = true;
        break;
      }
    }

    if (foundHigh) {
      let lo = low;
      let hi = high;
      for (let i = 0; i < 20 && hi - lo > 0.01; i += 1) {
        const mid = round2((lo + hi) / 2);
        if (mid <= lo || mid >= hi) break;
        const midProfit = evaluateAt(mid).calc.netProfit;
        if (midProfit >= targetProfit - 1e-6) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      breakEvenAbovePrice = ceil2(hi);
    }

    const feeCliffChanged = hasFeeRuleChange(
      hasFeeRules,
      bestLower.feeLookup,
      curFeeLookup
    );
    const freightDrop = bestLower.calc.freightValue - currentCalc.freightValue;
    const freightCliffChanged = hasShippingTable && freightDrop < -0.01;
    const trigger = resolveTrigger(feeCliffChanged, freightCliffChanged);
    const dropAmount = round2(salePrice - bestLower.price);
    const triggerText = triggerLabelPtBr(trigger);

    const reason =
      breakEvenAbovePrice !== null
        ? `Baixando ${formatBrl(dropAmount)} você sai de uma faixa de ${triggerText} mais cara e ganha +${formatBrl(bestLower.netProfitGain)}/un de lucro líquido (ou precisaria subir para ${formatBrl(breakEvenAbovePrice)}+ para empatar).`
        : `Baixando ${formatBrl(dropAmount)} você sai de uma faixa de ${triggerText} mais cara e ganha +${formatBrl(bestLower.netProfitGain)}/un de lucro líquido.`;

    return {
      id: idBase,
      sourceType,
      pricingTableId,
      pricingTableName,
      sourceLabel,
      productId: input.product.id,
      sku: input.product.sku,
      productName: input.product.name,
      platformId: input.platform.id,
      platformName: input.platform.name,
      platformColor: input.platform.color,
      feeTableName,
      shippingTableName,
      direction: "lower_price",
      trigger,
      currentPrice: salePrice,
      suggestedPrice: bestLower.price,
      priceDelta: round2(bestLower.price - salePrice),
      currentNetProfit: currentCalc.netProfit,
      suggestedNetProfit: bestLower.calc.netProfit,
      netProfitGain: bestLower.netProfitGain,
      currentMarginPercent: currentCalc.profitMarginPercent,
      suggestedMarginPercent: bestLower.calc.profitMarginPercent,
      marginGainPoints: round2(
        bestLower.calc.profitMarginPercent - currentCalc.profitMarginPercent
      ),
      currentFeeValue: currentCalc.feeValue,
      suggestedFeeValue: bestLower.calc.feeValue,
      currentFreightValue: currentCalc.freightValue,
      suggestedFreightValue: bestLower.calc.freightValue,
      breakEvenAbovePrice,
      reason,
      href,
    };
  }

  // 2. Busca secundária: subir levemente para entrar em faixa menor de taxa/frete
  const maxRaiseDelta = Math.min(15, Math.max(2, salePrice * 0.1));
  const curFeePlusFreight = round2(
    currentCalc.feeValue + currentCalc.freightValue
  );
  let bestRaise: {
    price: number;
    priceDelta: number;
    calc: ReturnType<typeof calculatePricingRow>;
    feeLookup: ReturnType<typeof resolveFeeForPrice> | null;
    netProfitGain: number;
    ratio: number;
  } | null = null;

  for (const candidatePrice of candidatePrices) {
    if (candidatePrice <= salePrice) continue;
    const priceDelta = round2(candidatePrice - salePrice);
    if (priceDelta > maxRaiseDelta + 0.0001) continue;

    if (
      input.product.competitorPrice !== null &&
      input.product.competitorPrice > 0 &&
      salePrice <= input.product.competitorPrice + 0.005 &&
      candidatePrice > input.product.competitorPrice + 0.005
    ) {
      continue;
    }

    const evaluated = evaluateAt(candidatePrice);
    const netProfitGain = round2(
      evaluated.calc.netProfit - currentCalc.netProfit
    );
    if (netProfitGain < minProfitGain) continue;

    const candFeePlusFreight = round2(
      evaluated.calc.feeValue + evaluated.calc.freightValue
    );
    const feeRuleChanged = hasFeeRuleChange(
      hasFeeRules,
      evaluated.feeLookup,
      curFeeLookup
    );
    const lowerCommissionRate = Boolean(
      evaluated.feeLookup &&
        curFeeLookup &&
        evaluated.feeLookup.commissionRate < curFeeLookup.commissionRate - 1e-6
    );

    const isGenuineCliffGain =
      candFeePlusFreight < curFeePlusFreight - 0.01 ||
      (feeRuleChanged &&
        lowerCommissionRate &&
        candFeePlusFreight - curFeePlusFreight <= priceDelta * 0.12 + 1e-6);

    if (!isGenuineCliffGain) continue;

    const ratio = netProfitGain / priceDelta;
    if (
      !bestRaise ||
      ratio > bestRaise.ratio + 0.0001 ||
      (Math.abs(ratio - bestRaise.ratio) <= 0.0001 &&
        netProfitGain > bestRaise.netProfitGain + 0.0001)
    ) {
      bestRaise = {
        price: candidatePrice,
        priceDelta,
        calc: evaluated.calc,
        feeLookup: evaluated.feeLookup,
        netProfitGain,
        ratio,
      };
    }
  }

  if (bestRaise) {
    const feeCliffChanged = hasFeeRuleChange(
      hasFeeRules,
      bestRaise.feeLookup,
      curFeeLookup
    );
    const freightDiff = bestRaise.calc.freightValue - currentCalc.freightValue;
    const freightCliffChanged =
      hasShippingTable && Math.abs(freightDiff) > 0.01;
    const trigger = resolveTrigger(feeCliffChanged, freightCliffChanged);
    const triggerText = triggerLabelPtBr(trigger);

    const reason = `Subindo apenas ${formatBrl(bestRaise.priceDelta)} você entra em uma faixa de ${triggerText} menor e ganha +${formatBrl(bestRaise.netProfitGain)}/un de lucro líquido.`;

    return {
      id: idBase,
      sourceType,
      pricingTableId,
      pricingTableName,
      sourceLabel,
      productId: input.product.id,
      sku: input.product.sku,
      productName: input.product.name,
      platformId: input.platform.id,
      platformName: input.platform.name,
      platformColor: input.platform.color,
      feeTableName,
      shippingTableName,
      direction: "raise_price",
      trigger,
      currentPrice: salePrice,
      suggestedPrice: bestRaise.price,
      priceDelta: bestRaise.priceDelta,
      currentNetProfit: currentCalc.netProfit,
      suggestedNetProfit: bestRaise.calc.netProfit,
      netProfitGain: bestRaise.netProfitGain,
      currentMarginPercent: currentCalc.profitMarginPercent,
      suggestedMarginPercent: bestRaise.calc.profitMarginPercent,
      marginGainPoints: round2(
        bestRaise.calc.profitMarginPercent - currentCalc.profitMarginPercent
      ),
      currentFeeValue: currentCalc.feeValue,
      suggestedFeeValue: bestRaise.calc.feeValue,
      currentFreightValue: currentCalc.freightValue,
      suggestedFreightValue: bestRaise.calc.freightValue,
      breakEvenAbovePrice: null,
      reason,
      href,
    };
  }

  return null;
}

function resolveShippingTablesForSelection(params: {
  platform: PlatformWithShippingDTO | undefined;
  shippingTableId: number | null;
  shippingTableById: Map<number, ShippingTableDTO>;
  ownerPlatformByTableId: Map<number, PlatformWithShippingDTO>;
}): {
  standardTable: ShippingTableDTO | null;
  optionalTable: ShippingTableDTO | null;
} {
  const { platform, shippingTableId, shippingTableById, ownerPlatformByTableId } =
    params;

  const explicitTable =
    shippingTableId !== null
      ? shippingTableById.get(shippingTableId)
      : undefined;

  const ownerPlatform =
    (explicitTable ? ownerPlatformByTableId.get(explicitTable.id) : undefined) ??
    platform;

  if (
    !explicitTable &&
    (!ownerPlatform || ownerPlatform.shippingTables.length === 0)
  ) {
    return { standardTable: null, optionalTable: null };
  }

  const standardTable =
    explicitTable?.shippingType === "frete_gratis_opcional"
      ? (ownerPlatform?.shippingTables.find(
          (t) => t.active && t.shippingType === "padrao"
        ) ?? explicitTable)
      : (explicitTable ??
        ownerPlatform?.shippingTables.find(
          (t) => t.active && t.shippingType !== "frete_gratis_opcional"
        ) ??
        ownerPlatform?.shippingTables[0] ??
        null);

  const optionalTable =
    ownerPlatform?.shippingTables.find(
      (t) => t.active && t.shippingType === "frete_gratis_opcional"
    ) ?? standardTable;

  return { standardTable, optionalTable };
}

export function findPriceCliffOpportunities(
  input: FindPriceCliffOpportunitiesInput
): PriceCliffOpportunity[] {
  const defaultTaxRateOnCost =
    input.defaultTaxRateOnCost !== undefined
      ? Math.max(0, Number(input.defaultTaxRateOnCost) || 0)
      : 10;
  const taxBaseMode: TaxBaseMode = input.taxBaseMode ?? "cost";
  const minProfitGain =
    input.minProfitGain !== undefined
      ? Math.max(0.01, Number(input.minProfitGain) || 0.25)
      : 0.25;

  const productById = new Map(input.products.map((p) => [p.id, p]));
  const platformById = new Map(input.platforms.map((p) => [p.id, p]));
  const shippingTableById = new Map<number, ShippingTableDTO>();
  const ownerPlatformByTableId = new Map<number, PlatformWithShippingDTO>();
  const feeTableById = new Map<number, FeeTableCalculationInput>();

  for (const platform of input.platforms) {
    for (const shippingTable of platform.shippingTables) {
      shippingTableById.set(shippingTable.id, shippingTable);
      ownerPlatformByTableId.set(shippingTable.id, platform);
    }
    for (const feeTable of platform.feeTables ?? []) {
      feeTableById.set(feeTable.id, { meta: feeTable, rules: feeTable.rules });
    }
  }

  const opportunities: PriceCliffOpportunity[] = [];
  const seenKeys = new Set<string>();

  for (const saved of input.savedPrices) {
    if (saved.salePrice <= 0) continue;
    const product = productById.get(saved.productId);
    const platform = platformById.get(saved.platformId);
    if (!product || !platform) continue;

    const dedupeKey = `${saved.productId}:${saved.platformId}:${saved.feeTableId ?? 0}:${saved.shippingTableId ?? 0}:${round2(saved.salePrice).toFixed(2)}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const { standardTable, optionalTable } = resolveShippingTablesForSelection({
      platform,
      shippingTableId: saved.shippingTableId,
      shippingTableById,
      ownerPlatformByTableId,
    });
    const feeTable = resolveFeeTableForSelection(
      platform,
      saved.feeTableId,
      feeTableById
    );

    const opportunity = analyzeSinglePriceCliff({
      product,
      platform,
      salePrice: saved.salePrice,
      feeTable,
      shippingTableStandard: standardTable,
      shippingTableOptional: optionalTable,
      customFreight: saved.customFreight,
      offerOptionalFreeShipping: saved.offerOptionalFreeShipping,
      fallbackFreight: 0,
      taxRateOnCost: defaultTaxRateOnCost,
      taxBaseMode,
      volumetricConfig: input.volumetricConfig,
      freeShippingOverrides: input.freeShippingOverrides,
      sourceType: "current",
      pricingTableId: null,
      pricingTableName: null,
      minProfitGain,
    });

    if (opportunity) {
      opportunities.push(opportunity);
    }
  }

  for (const table of input.pricingTables ?? []) {
    const platform = platformById.get(table.platformId);
    if (!platform) continue;

    const { standardTable, optionalTable } = resolveShippingTablesForSelection({
      platform,
      shippingTableId: table.shippingTableId,
      shippingTableById,
      ownerPlatformByTableId,
    });
    const feeTable = resolveFeeTableForSelection(
      platform,
      table.feeTableId,
      feeTableById
    );

    for (const item of table.items) {
      if (item.salePrice <= 0) continue;
      const product = productById.get(item.productId);
      if (!product) continue;

      const dedupeKey = `${item.productId}:${table.platformId}:${table.feeTableId ?? 0}:${table.shippingTableId ?? 0}:${round2(item.salePrice).toFixed(2)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const otherAdditions = table.enableOtherAdditions
        ? (item.otherAdditions ?? table.defaultOtherAdditions)
        : 0;
      const otherDiscounts = table.enableOtherDiscounts
        ? (item.otherDiscounts ?? table.defaultOtherDiscounts)
        : 0;

      const opportunity = analyzeSinglePriceCliff({
        product,
        platform: {
          id: platform.id,
          name: platform.name,
          color: platform.color,
          commissionRate: table.commissionRate,
          fixedFee: table.fixedFee,
        },
        salePrice: item.salePrice,
        feeTable,
        shippingTableStandard: standardTable,
        shippingTableOptional: optionalTable,
        customFreight: item.customFreight,
        offerOptionalFreeShipping: item.offerOptionalFreeShipping,
        fallbackFreight: table.defaultFreight,
        taxRateOnCost: table.taxRateOnCost,
        taxBaseMode,
        otherAdditions,
        otherAdditionsType: table.otherAdditionsType as AdjustmentMode,
        otherDiscounts,
        otherDiscountsType: table.otherDiscountsType as AdjustmentMode,
        volumetricConfig: input.volumetricConfig,
        freeShippingOverrides: input.freeShippingOverrides,
        sourceType: "pricing_table",
        pricingTableId: table.id,
        pricingTableName: table.name,
        minProfitGain,
      });

      if (opportunity) {
        opportunities.push(opportunity);
      }
    }
  }

  return opportunities.sort((a, b) => {
    if (Math.abs(b.netProfitGain - a.netProfitGain) > 0.0001) {
      return b.netProfitGain - a.netProfitGain;
    }
    if (a.direction !== b.direction) {
      return a.direction === "lower_price" ? -1 : 1;
    }
    return a.sku.localeCompare(b.sku);
  });
}

export function summarizePriceCliffOpportunities(
  opportunities: readonly PriceCliffOpportunity[]
): PriceCliffSummary {
  let lowerPriceCount = 0;
  let raisePriceCount = 0;
  let totalPotentialGainPerUnit = 0;

  for (const opp of opportunities) {
    if (opp.direction === "lower_price") {
      lowerPriceCount += 1;
    } else {
      raisePriceCount += 1;
    }
    totalPotentialGainPerUnit += opp.netProfitGain;
  }

  return {
    totalCount: opportunities.length,
    lowerPriceCount,
    raisePriceCount,
    totalPotentialGainPerUnit: round2(totalPotentialGainPerUnit),
    bestOpportunity: opportunities[0] ?? null,
  };
}

export function formatPriceCliffNotificationDescription(
  opportunity: PriceCliffOpportunity
): string {
  if (opportunity.direction === "lower_price") {
    return `Ex.: ${opportunity.sku} (${opportunity.platformName}) de ${formatBrl(opportunity.currentPrice)} → ${formatBrl(opportunity.suggestedPrice)} gera +${formatBrl(opportunity.netProfitGain)}/un de lucro líquido (vendendo mais barato!).`;
  }
  return `Ex.: ${opportunity.sku} (${opportunity.platformName}) de ${formatBrl(opportunity.currentPrice)} → ${formatBrl(opportunity.suggestedPrice)} entra em faixa menor e gera +${formatBrl(opportunity.netProfitGain)}/un de lucro líquido.`;
}
