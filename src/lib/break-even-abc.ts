import type { ProductPlatformReportRow } from "./manager-reports";

export type FixedCostCategory =
  | "estrutura"
  | "pessoal"
  | "sistemas"
  | "marketing"
  | "operacional"
  | "outros";

export interface MonthlyFixedCostDTO {
  id: number;
  name: string;
  category: FixedCostCategory;
  amount: number;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AbcClass = "A" | "B" | "C" | "D";

export interface BreakEvenAbcRow {
  key: string;
  productId: number;
  sku: string;
  productName: string;
  platformId: number;
  platformName: string;
  platformColor: string;
  salePrice: number;
  unitNetProfit: number;
  profitMarginPercent: number;
  monthlyQuantity: number;
  projectedRevenue: number;
  projectedNetProfit: number;
  profitSharePercent: number;
  cumulativeProfitSharePercent: number;
  abcClass: AbcClass;
}

export interface AbcClassSummary {
  abcClass: AbcClass;
  label: string;
  count: number;
  projectedRevenue: number;
  projectedNetProfit: number;
  profitSharePercent: number;
}

export interface FixedCostCategorySummary {
  category: FixedCostCategory;
  label: string;
  totalAmount: number;
  sharePercent: number;
}

export interface BreakEvenAbcResult {
  mode: "estimated_volume" | "unit_simulation";
  totalMonthlyFixedCosts: number;
  desiredMonthlyProfit: number;
  targetTotalToCover: number;
  totalProjectedRevenue: number;
  totalProjectedProfit: number;
  totalPositiveProfit: number;
  totalProjectedUnits: number;
  weightedContributionMarginPercent: number;
  averageUnitNetProfit: number;
  breakEvenRevenue: number | null;
  breakEvenUnits: number | null;
  targetRevenueWithDesiredProfit: number | null;
  targetUnitsWithDesiredProfit: number | null;
  projectedOperatingResult: number;
  breakEvenCoveragePercent: number;
  rows: BreakEvenAbcRow[];
  classSummaries: AbcClassSummary[];
  fixedCostByCategory: FixedCostCategorySummary[];
}

export const FIXED_COST_CATEGORIES: readonly {
  value: FixedCostCategory;
  label: string;
}[] = [
  { value: "estrutura", label: "Estrutura / Aluguel" },
  { value: "pessoal", label: "Equipe / Pró-labore" },
  { value: "sistemas", label: "Sistemas / ERP" },
  { value: "marketing", label: "Marketing / Agências" },
  { value: "operacional", label: "Operacional / Logística" },
  { value: "outros", label: "Outros" },
];

export const FIXED_COST_CATEGORY_LABELS: Record<FixedCostCategory, string> = {
  estrutura: "Estrutura / Aluguel",
  pessoal: "Equipe / Pró-labore",
  sistemas: "Sistemas / ERP",
  marketing: "Marketing / Agências",
  operacional: "Operacional / Logística",
  outros: "Outros",
};

export const ABC_CLASS_LABELS: Record<AbcClass, string> = {
  A: "Classe A (até 80% do lucro)",
  B: "Classe B (80% a 95% do lucro)",
  C: "Classe C (últimos 5% do lucro)",
  D: "Classe D (Prejuízo / zero)",
};

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

export function salesEstimateKey(productId: number, platformId: number): string {
  return `${productId}:${platformId}`;
}

export function normalizeFixedCostCategory(raw?: string | null): FixedCostCategory {
  if (
    raw === "estrutura" ||
    raw === "pessoal" ||
    raw === "sistemas" ||
    raw === "marketing" ||
    raw === "operacional" ||
    raw === "outros"
  ) {
    return raw;
  }
  return "operacional";
}

export function calculateBreakEvenAndAbc(input: {
  fixedCosts: readonly MonthlyFixedCostDTO[];
  productRows: readonly ProductPlatformReportRow[];
  salesEstimates: Record<string, number>;
  platformId?: number | null;
  desiredMonthlyProfit?: number;
}): BreakEvenAbcResult {
  const activeFixedCosts = input.fixedCosts.filter((c) => c.active);
  const totalMonthlyFixedCosts = round2(
    activeFixedCosts.reduce((sum, item) => sum + Math.max(0, item.amount), 0)
  );
  const desiredMonthlyProfit = round2(
    Math.max(0, Number(input.desiredMonthlyProfit) || 0)
  );
  const targetTotalToCover = round2(
    totalMonthlyFixedCosts + desiredMonthlyProfit
  );

  // Resumo por categoria de custo fixo
  const categoryTotals = new Map<FixedCostCategory, number>();
  for (const item of activeFixedCosts) {
    categoryTotals.set(
      item.category,
      round2((categoryTotals.get(item.category) ?? 0) + Math.max(0, item.amount))
    );
  }
  const fixedCostByCategory: FixedCostCategorySummary[] = Array.from(
    categoryTotals.entries()
  )
    .map(([category, totalAmount]) => ({
      category,
      label: FIXED_COST_CATEGORY_LABELS[category],
      totalAmount,
      sharePercent:
        totalMonthlyFixedCosts > 0
          ? round2((totalAmount / totalMonthlyFixedCosts) * 100)
          : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const filteredProductRows = input.platformId
    ? input.productRows.filter((r) => r.platformId === input.platformId)
    : input.productRows;

  const hasAnyPositiveEstimate = filteredProductRows.some(
    (r) => (input.salesEstimates[salesEstimateKey(r.productId, r.platformId)] ?? 0) > 0
  );
  const mode: "estimated_volume" | "unit_simulation" = hasAnyPositiveEstimate
    ? "estimated_volume"
    : "unit_simulation";

  const workingRows = filteredProductRows.map((row) => {
    const rawQty =
      input.salesEstimates[salesEstimateKey(row.productId, row.platformId)] ?? 0;
    const monthlyQuantity =
      mode === "estimated_volume" ? Math.max(0, Math.floor(rawQty)) : 1;
    const projectedRevenue = round2(row.salePrice * monthlyQuantity);
    const projectedNetProfit = round2(row.netProfit * monthlyQuantity);
    return {
      key: salesEstimateKey(row.productId, row.platformId),
      productId: row.productId,
      sku: row.sku,
      productName: row.productName,
      platformId: row.platformId,
      platformName: row.platformName,
      platformColor: row.platformColor,
      salePrice: row.salePrice,
      unitNetProfit: row.netProfit,
      profitMarginPercent: row.profitMarginPercent,
      monthlyQuantity,
      projectedRevenue,
      projectedNetProfit,
    };
  });

  workingRows.sort((a, b) => {
    if (Math.abs(b.projectedNetProfit - a.projectedNetProfit) > 0.0001) {
      return b.projectedNetProfit - a.projectedNetProfit;
    }
    return b.projectedRevenue - a.projectedRevenue;
  });

  const totalProjectedRevenue = round2(
    workingRows.reduce((sum, r) => sum + r.projectedRevenue, 0)
  );
  const totalProjectedProfit = round2(
    workingRows.reduce((sum, r) => sum + r.projectedNetProfit, 0)
  );
  const totalPositiveProfit = round2(
    workingRows.reduce(
      (sum, r) => sum + (r.projectedNetProfit > 0 ? r.projectedNetProfit : 0),
      0
    )
  );
  const totalProjectedUnits = workingRows.reduce(
    (sum, r) => sum + r.monthlyQuantity,
    0
  );

  let cumulativePositive = 0;
  const rows: BreakEvenAbcRow[] = workingRows.map((row) => {
    if (row.projectedNetProfit <= 0 || totalPositiveProfit <= 0) {
      return {
        ...row,
        profitSharePercent: 0,
        cumulativeProfitSharePercent:
          totalPositiveProfit > 0
            ? round2((cumulativePositive / totalPositiveProfit) * 100)
            : 0,
        abcClass: "D",
      };
    }

    const prevShare = (cumulativePositive / totalPositiveProfit) * 100;
    const share = (row.projectedNetProfit / totalPositiveProfit) * 100;
    cumulativePositive += row.projectedNetProfit;
    const cumShare = Math.min(
      100,
      round2((cumulativePositive / totalPositiveProfit) * 100)
    );

    const abcClass: AbcClass =
      prevShare < 80 - 1e-6 ? "A" : prevShare < 95 - 1e-6 ? "B" : "C";

    return {
      ...row,
      profitSharePercent: round2(share),
      cumulativeProfitSharePercent: cumShare,
      abcClass,
    };
  });

  const classes: AbcClass[] = ["A", "B", "C", "D"];
  const classSummaries: AbcClassSummary[] = classes.map((abcClass) => {
    const group = rows.filter((r) => r.abcClass === abcClass);
    const projectedRevenue = round2(
      group.reduce((sum, r) => sum + r.projectedRevenue, 0)
    );
    const projectedNetProfit = round2(
      group.reduce((sum, r) => sum + r.projectedNetProfit, 0)
    );
    const profitSharePercent =
      abcClass !== "D" && totalPositiveProfit > 0
        ? round2((projectedNetProfit / totalPositiveProfit) * 100)
        : 0;
    return {
      abcClass,
      label: ABC_CLASS_LABELS[abcClass],
      count: group.length,
      projectedRevenue,
      projectedNetProfit,
      profitSharePercent,
    };
  });

  const weightedContributionMarginPercent =
    totalProjectedRevenue > 0
      ? round2((totalProjectedProfit / totalProjectedRevenue) * 100)
      : 0;
  const averageUnitNetProfit =
    totalProjectedUnits > 0
      ? round2(totalProjectedProfit / totalProjectedUnits)
      : 0;

  const breakEvenRevenue =
    totalMonthlyFixedCosts <= 0
      ? 0
      : weightedContributionMarginPercent > 0
        ? round2(
            totalMonthlyFixedCosts / (weightedContributionMarginPercent / 100)
          )
        : null;
  const breakEvenUnits =
    totalMonthlyFixedCosts <= 0
      ? 0
      : averageUnitNetProfit > 0
        ? Math.ceil(totalMonthlyFixedCosts / averageUnitNetProfit)
        : null;

  const targetRevenueWithDesiredProfit =
    targetTotalToCover <= 0
      ? 0
      : weightedContributionMarginPercent > 0
        ? round2(targetTotalToCover / (weightedContributionMarginPercent / 100))
        : null;
  const targetUnitsWithDesiredProfit =
    targetTotalToCover <= 0
      ? 0
      : averageUnitNetProfit > 0
        ? Math.ceil(targetTotalToCover / averageUnitNetProfit)
        : null;

  const projectedOperatingResult = round2(
    totalProjectedProfit - totalMonthlyFixedCosts
  );
  const breakEvenCoveragePercent =
    totalMonthlyFixedCosts > 0
      ? round2((totalProjectedProfit / totalMonthlyFixedCosts) * 100)
      : totalProjectedProfit > 0
        ? 100
        : 0;

  return {
    mode,
    totalMonthlyFixedCosts,
    desiredMonthlyProfit,
    targetTotalToCover,
    totalProjectedRevenue,
    totalProjectedProfit,
    totalPositiveProfit,
    totalProjectedUnits,
    weightedContributionMarginPercent,
    averageUnitNetProfit,
    breakEvenRevenue,
    breakEvenUnits,
    targetRevenueWithDesiredProfit,
    targetUnitsWithDesiredProfit,
    projectedOperatingResult,
    breakEvenCoveragePercent,
    rows,
    classSummaries,
    fixedCostByCategory,
  };
}
