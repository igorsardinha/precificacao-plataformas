import {
  normalizeVolumetricMode,
  type VolumetricConfig,
  type VolumetricMode,
} from "./system-parameters-shared";
import { calculateVolumetricWeight } from "./validators";

export interface ShippingRuleLike {
  id: number;
  weightMinKg: number;
  weightMaxKg: number | null;
  priceMin: number;
  priceMax: number | null;
  cost: number;
}

export interface ShippingTableMetaLike {
  capHalfPriceBelow: number | null;
  minCost?: number | null;
  freeShippingMandatoryFrom?: number | null;
  volumetricMode?: VolumetricMode | string;
  volumetricDivisor?: number | null;
}

export interface ShippingLookupInput {
  price: number;
  weightKg: number;
  widthCm?: number | null;
  lengthCm?: number | null;
  heightCm?: number | null;
  useVolumetricWeight?: boolean;
  volumetricDivisor?: number;
}

export type FreeShippingStatus =
  | "mandatory"
  | "optional_enabled"
  | "optional_disabled"
  | "none";

export interface ShippingLookupResult {
  matched: boolean;
  ruleId: number | null;
  baseCost: number | null;
  finalCost: number | null;
  cappedByHalfPrice: boolean;
  flooredByMinCost: boolean;
  freeShippingStatus: FreeShippingStatus;
  realWeightKg: number;
  volumetricWeightKg: number;
  consideredWeightKg: number;
  volumetricEnabled: boolean;
  volumetricDivisorUsed: number;
  usedVolumetricWeight: boolean;
  price: number;
  weightRangeLabel: string | null;
  priceRangeLabel: string | null;
}

export function resolveEffectiveVolumetricConfig(
  tableMeta?: Pick<
    ShippingTableMetaLike,
    "volumetricMode" | "volumetricDivisor"
  > | null,
  globalConfig?: Partial<VolumetricConfig> | null
): {
  useVolumetricWeight: boolean;
  volumetricDivisor: number;
  source: "table_enabled" | "table_disabled" | "global";
} {
  const mode = normalizeVolumetricMode(tableMeta?.volumetricMode);
  const tableDivisor =
    tableMeta?.volumetricDivisor !== null &&
    tableMeta?.volumetricDivisor !== undefined &&
    Number.isFinite(tableMeta.volumetricDivisor) &&
    tableMeta.volumetricDivisor > 0
      ? Math.round(tableMeta.volumetricDivisor)
      : null;

  const globalDivisor =
    globalConfig?.volumetricDivisor !== undefined &&
    Number.isFinite(globalConfig.volumetricDivisor) &&
    globalConfig.volumetricDivisor > 0
      ? Math.round(globalConfig.volumetricDivisor)
      : 6000;

  const volumetricDivisor = tableDivisor ?? globalDivisor;

  if (mode === "enabled") {
    return {
      useVolumetricWeight: true,
      volumetricDivisor,
      source: "table_enabled",
    };
  }

  if (mode === "disabled") {
    return {
      useVolumetricWeight: false,
      volumetricDivisor,
      source: "table_disabled",
    };
  }

  return {
    useVolumetricWeight: globalConfig?.useVolumetricWeight ?? true,
    volumetricDivisor,
    source: "global",
  };
}

function formatNumberPtBr(value: number, maxDecimals = 3): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

function formatBrlNumber(value: number): string {
  const hasCents = Math.abs(value - Math.round(value)) > 0.0001;
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export function formatWeightRange(
  minKg: number,
  maxKg: number | null
): string {
  if (minKg === 0 && maxKg !== null) {
    return `Até ${formatNumberPtBr(maxKg)} kg`;
  }
  if (maxKg === null) {
    return `Mais de ${formatNumberPtBr(minKg)} kg`;
  }
  return `De ${formatNumberPtBr(minKg)} a ${formatNumberPtBr(maxKg)} kg`;
}

export function formatPriceRange(
  min: number,
  max: number | null,
  capHalfPriceBelow?: number | null
): string {
  if (max === null) {
    return `A partir de R$ ${formatBrlNumber(min)}`;
  }
  const suffix =
    capHalfPriceBelow !== null &&
    capHalfPriceBelow !== undefined &&
    min === 0 &&
    max < capHalfPriceBelow
      ? "*"
      : "";
  return `R$ ${formatBrlNumber(min)} a R$ ${formatBrlNumber(max)}${suffix}`;
}

export function findShippingCost(
  tableMeta: ShippingTableMetaLike,
  rules: readonly ShippingRuleLike[],
  input: ShippingLookupInput
): ShippingLookupResult {
  const realWeightKg = Math.max(0, Number(input.weightKg) || 0);
  const widthCm = Number(input.widthCm) || 0;
  const lengthCm = Number(input.lengthCm) || 0;
  const heightCm = Number(input.heightCm) || 0;

  const effectiveVolumetric = resolveEffectiveVolumetricConfig(tableMeta, {
    useVolumetricWeight: input.useVolumetricWeight,
    volumetricDivisor: input.volumetricDivisor,
  });

  const volumetricWeightKg =
    widthCm > 0 && lengthCm > 0 && heightCm > 0
      ? calculateVolumetricWeight(
          widthCm,
          lengthCm,
          heightCm,
          effectiveVolumetric.volumetricDivisor
        )
      : 0;

  const consideredWeightKg = effectiveVolumetric.useVolumetricWeight
    ? Math.max(realWeightKg, volumetricWeightKg)
    : realWeightKg;
  const usedVolumetricWeight =
    effectiveVolumetric.useVolumetricWeight && volumetricWeightKg > realWeightKg;
  const roundedPrice = Math.max(
    0,
    Math.round((Number(input.price) || 0) * 100) / 100
  );

  const mandatoryFrom = tableMeta.freeShippingMandatoryFrom ?? null;
  const freeShippingStatus: FreeShippingStatus =
    mandatoryFrom !== null && roundedPrice >= mandatoryFrom
      ? "mandatory"
      : mandatoryFrom !== null
        ? "optional_disabled"
        : "none";

  const matchedRule = rules.find((rule) => {
    const matchesWeight =
      rule.weightMinKg === 0
        ? consideredWeightKg >= 0 &&
          (rule.weightMaxKg === null || consideredWeightKg <= rule.weightMaxKg)
        : consideredWeightKg > rule.weightMinKg &&
          (rule.weightMaxKg === null || consideredWeightKg <= rule.weightMaxKg);

    const matchesPrice =
      roundedPrice >= rule.priceMin &&
      (rule.priceMax === null || roundedPrice <= rule.priceMax);

    return matchesWeight && matchesPrice;
  });

  if (!matchedRule) {
    return {
      matched: false,
      ruleId: null,
      baseCost: null,
      finalCost: null,
      cappedByHalfPrice: false,
      flooredByMinCost: false,
      freeShippingStatus,
      realWeightKg,
      volumetricWeightKg,
      consideredWeightKg,
      volumetricEnabled: effectiveVolumetric.useVolumetricWeight,
      volumetricDivisorUsed: effectiveVolumetric.volumetricDivisor,
      usedVolumetricWeight,
      price: roundedPrice,
      weightRangeLabel: null,
      priceRangeLabel: null,
    };
  }

  let finalCost = matchedRule.cost;
  let cappedByHalfPrice = false;
  let flooredByMinCost = false;

  if (
    tableMeta.capHalfPriceBelow !== null &&
    roundedPrice < tableMeta.capHalfPriceBelow
  ) {
    const halfPriceCap = Number((roundedPrice / 2).toFixed(2));
    if (halfPriceCap < matchedRule.cost) {
      finalCost = halfPriceCap;
      cappedByHalfPrice = true;
    }
  }

  if (
    tableMeta.minCost !== null &&
    tableMeta.minCost !== undefined &&
    finalCost < tableMeta.minCost
  ) {
    finalCost = Number(tableMeta.minCost.toFixed(2));
    flooredByMinCost = true;
    cappedByHalfPrice = false;
  }

  return {
    matched: true,
    ruleId: matchedRule.id,
    baseCost: matchedRule.cost,
    finalCost,
    cappedByHalfPrice,
    flooredByMinCost,
    freeShippingStatus,
    realWeightKg,
    volumetricWeightKg,
    consideredWeightKg,
    volumetricEnabled: effectiveVolumetric.useVolumetricWeight,
    volumetricDivisorUsed: effectiveVolumetric.volumetricDivisor,
    usedVolumetricWeight,
    price: roundedPrice,
    weightRangeLabel: formatWeightRange(
      matchedRule.weightMinKg,
      matchedRule.weightMaxKg
    ),
    priceRangeLabel: formatPriceRange(
      matchedRule.priceMin,
      matchedRule.priceMax,
      tableMeta.capHalfPriceBelow
    ),
  };
}

export interface ShippingTableBundle {
  meta: ShippingTableMetaLike;
  rules: readonly ShippingRuleLike[];
}

export interface FreeShippingOverrides {
  mandatoryThreshold?: number;
  minCost?: number;
}

export interface ResolvePlatformShippingParams {
  standardTable: ShippingTableBundle | null;
  optionalFreeShippingTable?: ShippingTableBundle | null;
  offerOptionalFreeShipping: boolean;
  freeShippingOverrides?: FreeShippingOverrides;
  input: ShippingLookupInput;
}

/**
 * Resolve o custo de frete considerando a regra de frete grátis obrigatório
 * (>= R$ 79,00) e frete grátis opcional (< R$ 79,00 com piso mínimo R$ 12,95).
 */
export function resolvePlatformShippingCost(
  params: ResolvePlatformShippingParams
): ShippingLookupResult {
  const {
    standardTable,
    optionalFreeShippingTable,
    offerOptionalFreeShipping,
    freeShippingOverrides,
    input,
  } = params;

  const roundedPrice = Math.max(
    0,
    Math.round((Number(input.price) || 0) * 100) / 100
  );

  const tableMandatoryFrom =
    standardTable?.meta.freeShippingMandatoryFrom ??
    optionalFreeShippingTable?.meta.freeShippingMandatoryFrom ??
    null;
  const mandatoryFrom =
    tableMandatoryFrom !== null
      ? (freeShippingOverrides?.mandatoryThreshold ?? tableMandatoryFrom)
      : null;

  // 1. A partir do limiar (padrão R$ 79,00): frete grátis obrigatório
  if (mandatoryFrom !== null && roundedPrice >= mandatoryFrom) {
    const targetTable = standardTable ?? optionalFreeShippingTable ?? null;
    if (!targetTable) {
      return findShippingCost({ capHalfPriceBelow: null }, [], input);
    }
    const result = findShippingCost(
      { ...targetTable.meta, freeShippingMandatoryFrom: mandatoryFrom },
      targetTable.rules,
      input
    );
    return {
      ...result,
      freeShippingStatus: "mandatory",
    };
  }

  // 2. Abaixo do limiar com frete grátis opcional ativado:
  //    Sem teto de 50% e piso mínimo configurável (padrão R$ 12,95).
  if (
    mandatoryFrom !== null &&
    roundedPrice < mandatoryFrom &&
    offerOptionalFreeShipping
  ) {
    const targetTable = optionalFreeShippingTable ?? standardTable ?? null;
    if (!targetTable) {
      return {
        ...findShippingCost({ capHalfPriceBelow: null }, [], input),
        freeShippingStatus: "optional_enabled",
      };
    }

    const enforcedMinCost =
      freeShippingOverrides?.minCost ?? targetTable.meta.minCost ?? 12.95;
    const result = findShippingCost(
      {
        ...targetTable.meta,
        freeShippingMandatoryFrom: mandatoryFrom,
        capHalfPriceBelow: null,
        minCost: enforcedMinCost,
      },
      targetTable.rules,
      input
    );

    if (!result.matched && standardTable && targetTable !== standardTable) {
      const fallbackResult = findShippingCost(
        {
          ...standardTable.meta,
          freeShippingMandatoryFrom: mandatoryFrom,
          capHalfPriceBelow: null,
          minCost: enforcedMinCost,
        },
        standardTable.rules,
        input
      );
      return {
        ...fallbackResult,
        freeShippingStatus: "optional_enabled",
      };
    }

    return {
      ...result,
      freeShippingStatus: "optional_enabled",
    };
  }

  // 3. Caso padrão (abaixo do limiar sem frete grátis opcional, ou sem regra)
  const targetTable = standardTable ?? optionalFreeShippingTable ?? null;
  if (!targetTable) {
    return findShippingCost({ capHalfPriceBelow: null }, [], input);
  }

  const result = findShippingCost(
    { ...targetTable.meta, freeShippingMandatoryFrom: mandatoryFrom },
    targetTable.rules,
    input
  );
  return {
    ...result,
    freeShippingStatus: mandatoryFrom !== null ? "optional_disabled" : "none",
  };
}
