export type FeeSellerType = "geral" | "cnpj" | "cpf";

export interface FeeRuleLike {
  id?: number;
  priceMin: number;
  priceMax: number | null;
  commissionRate: number;
  fixedFee: number;
}

export interface FeeTableMetaLike {
  id?: number;
  name?: string;
  sellerType?: string | null;
  extraPercentRate: number;
  extraPercentMaxCap: number | null;
  fixedFeeHalfPriceBelow: number | null;
}

export interface FeeTableCalculationInput {
  meta: FeeTableMetaLike;
  rules: readonly FeeRuleLike[];
}

export interface FeeLookupResult {
  matched: boolean;
  ruleId: number | null;
  commissionRate: number;
  fixedFee: number;
  commissionValue: number;
  fixedFeeValue: number;
  extraFeeRate: number;
  extraFeeValue: number;
  extraFeeCapped: boolean;
  fixedFeeCappedByHalfPrice: boolean;
  totalFeeValue: number;
  priceRangeLabel: string;
  summaryLabel: string;
}

export const FEE_SELLER_TYPE_LABELS: Record<FeeSellerType, string> = {
  geral: "Geral / Padrão",
  cnpj: "CNPJ",
  cpf: "CPF",
};

export function normalizeFeeSellerType(
  value?: string | null
): FeeSellerType {
  if (value === "cnpj") return "cnpj";
  if (value === "cpf") return "cpf";
  return "geral";
}

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

function formatBrlPlain(value: number): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPercentPlain(value: number): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function formatFeePriceRangeLabel(
  priceMin: number,
  priceMax: number | null
): string {
  if (priceMax === null || priceMax === undefined) {
    return `A partir de R$ ${formatBrlPlain(priceMin)}`;
  }
  return `R$ ${formatBrlPlain(priceMin)} a R$ ${formatBrlPlain(priceMax)}`;
}

/**
 * Resolve todas as parcelas da taxa variável de marketplace para um preço de venda:
 * - Faixa de preço correspondente (comissão % + taxa fixa R$)
 * - Regra opcional de taxa fixa limitada a 50% do valor abaixo de um limiar (ex.: Shopee < R$ 9,00)
 * - Percentual adicional com teto opcional em R$ (ex.: TikTok Programa de Frete 6% teto R$ 50,00)
 */
export function resolveFeeForPrice(
  table: FeeTableCalculationInput,
  salePrice: number,
  fallback?: { commissionRate?: number; fixedFee?: number }
): FeeLookupResult {
  const safePrice = round2(Math.max(0, Number(salePrice) || 0));

  if (safePrice <= 0) {
    return {
      matched: false,
      ruleId: null,
      commissionRate: Math.max(0, Number(fallback?.commissionRate) || 0),
      fixedFee: Math.max(0, Number(fallback?.fixedFee) || 0),
      commissionValue: 0,
      fixedFeeValue: 0,
      extraFeeRate: Math.max(0, Number(table.meta.extraPercentRate) || 0),
      extraFeeValue: 0,
      extraFeeCapped: false,
      fixedFeeCappedByHalfPrice: false,
      totalFeeValue: 0,
      priceRangeLabel: "-",
      summaryLabel: "-",
    };
  }

  const sortedRules = [...table.rules].sort((a, b) => a.priceMin - b.priceMin);
  const matchedRule = sortedRules.find((rule) => {
    const min = Math.max(0, Number(rule.priceMin) || 0);
    const max =
      rule.priceMax !== null && rule.priceMax !== undefined
        ? Math.max(0, Number(rule.priceMax) || 0)
        : null;
    const minOk = safePrice >= min - 1e-6;
    const maxOk = max === null || safePrice <= max + 1e-6;
    return minOk && maxOk;
  });

  const commissionRate = matchedRule
    ? Math.max(0, Number(matchedRule.commissionRate) || 0)
    : Math.max(0, Number(fallback?.commissionRate) || 0);
  const ruleFixedFee = matchedRule
    ? Math.max(0, Number(matchedRule.fixedFee) || 0)
    : Math.max(0, Number(fallback?.fixedFee) || 0);

  const commissionValue = round2(safePrice * (commissionRate / 100));

  const halfBelow =
    table.meta.fixedFeeHalfPriceBelow !== null &&
    table.meta.fixedFeeHalfPriceBelow !== undefined
      ? Math.max(0, Number(table.meta.fixedFeeHalfPriceBelow) || 0)
      : null;

  const fixedFeeCappedByHalfPrice =
    halfBelow !== null && halfBelow > 0 && safePrice < halfBelow - 1e-6;

  const fixedFeeValue = fixedFeeCappedByHalfPrice
    ? round2(safePrice * 0.5)
    : round2(ruleFixedFee);

  const extraFeeRate = Math.max(0, Number(table.meta.extraPercentRate) || 0);
  const extraCap =
    table.meta.extraPercentMaxCap !== null &&
    table.meta.extraPercentMaxCap !== undefined
      ? Math.max(0, Number(table.meta.extraPercentMaxCap) || 0)
      : null;

  const rawExtra =
    extraFeeRate > 0 ? round2(safePrice * (extraFeeRate / 100)) : 0;
  const extraFeeCapped =
    extraFeeRate > 0 && extraCap !== null && rawExtra > extraCap + 1e-6;
  const extraFeeValue = extraFeeCapped && extraCap !== null ? round2(extraCap) : rawExtra;

  const totalFeeValue = round2(commissionValue + fixedFeeValue + extraFeeValue);

  const priceRangeLabel = matchedRule
    ? formatFeePriceRangeLabel(matchedRule.priceMin, matchedRule.priceMax)
    : "Regra padrão da plataforma";

  const parts: string[] = [`${formatPercentPlain(commissionRate)}%`];
  if (fixedFeeCappedByHalfPrice && halfBelow !== null) {
    parts.push(`50% (< R$ ${formatBrlPlain(halfBelow)})`);
  } else if (fixedFeeValue > 0) {
    parts.push(`R$ ${formatBrlPlain(fixedFeeValue)}`);
  }
  if (extraFeeRate > 0) {
    if (extraFeeCapped && extraCap !== null) {
      parts.push(`teto R$ ${formatBrlPlain(extraCap)}`);
    } else {
      parts.push(`+${formatPercentPlain(extraFeeRate)}%`);
    }
  }

  return {
    matched: Boolean(matchedRule),
    ruleId: matchedRule?.id ?? null,
    commissionRate,
    fixedFee: fixedFeeValue,
    commissionValue,
    fixedFeeValue,
    extraFeeRate,
    extraFeeValue,
    extraFeeCapped,
    fixedFeeCappedByHalfPrice,
    totalFeeValue,
    priceRangeLabel,
    summaryLabel: parts.join(" + "),
  };
}

export interface PlatformWithFeeTablesLike {
  feeTables?: readonly (FeeTableMetaLike & {
    id: number;
    active: boolean;
    rules: readonly FeeRuleLike[];
  })[];
}

export function resolveFeeTableForSelection(
  platform: PlatformWithFeeTablesLike | undefined,
  feeTableId: number | null | undefined,
  feeTableById?: Map<number, FeeTableCalculationInput>
): FeeTableCalculationInput | null {
  if (!feeTableId || feeTableId <= 0) {
    return null;
  }

  const fromMap = feeTableById?.get(feeTableId);
  if (fromMap) {
    return fromMap;
  }

  const found = platform?.feeTables?.find((t) => t.id === feeTableId);
  if (!found) {
    return null;
  }

  return {
    meta: found,
    rules: found.rules,
  };
}
