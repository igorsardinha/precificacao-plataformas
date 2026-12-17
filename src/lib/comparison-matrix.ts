import {
  resolveFeeTableForSelection,
  type FeeTableCalculationInput,
} from "./fees";
import {
  classifyMargin,
  resolveFreightValue,
  type MarginHealthStatus,
  type PlatformWithShippingDTO,
} from "./manager-reports";
import { calculatePricingRow } from "./pricing";
import type {
  ProductDTO,
  ProductPlatformPriceDTO,
  ShippingTableDTO,
} from "./serializers";
import type { FreeShippingOverrides } from "./shipping";
import type { TaxBaseMode, VolumetricConfig } from "./system-parameters-shared";

export interface SkuPlatformCellDTO {
  platformId: number;
  platformName: string;
  platformColor: string;
  priced: boolean;
  salePrice: number;
  freightValue: number;
  feeValue: number;
  netProfit: number;
  profitMarginPercent: number;
  markupPercent: number;
  markupFactor: number;
  status: MarginHealthStatus | "unpriced";
  aboveCompetitor: boolean;
  competitorDiffValue: number | null;
  competitorDiffPercent: number | null;
  belowMinMargin: boolean;
}

export interface SkuComparisonRowDTO {
  product: ProductDTO;
  cellsByPlatformId: Record<number, SkuPlatformCellDTO>;
  pricedPlatformsCount: number;
  bestPlatformId: number | null;
  worstPlatformId: number | null;
  hasLoss: boolean;
  hasAboveCompetitor: boolean;
  hasBelowMinMargin: boolean;
}

export interface ComparisonMatrixSummaryDTO {
  totalProducts: number;
  totalPlatforms: number;
  fullyPricedProductsCount: number;
  lossCellsCount: number;
  aboveCompetitorCellsCount: number;
  belowMinMarginCellsCount: number;
}

export interface SkuPlatformMatrixResult {
  platforms: PlatformWithShippingDTO[];
  rows: SkuComparisonRowDTO[];
  summary: ComparisonMatrixSummaryDTO;
}

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

export function buildSkuPlatformMatrix(input: {
  products: ProductDTO[];
  platforms: PlatformWithShippingDTO[];
  savedPrices: ProductPlatformPriceDTO[];
  lowMarginThreshold?: number;
  defaultTaxRateOnCost?: number;
  taxBaseMode?: TaxBaseMode;
  volumetricConfig?: VolumetricConfig;
  freeShippingOverrides?: FreeShippingOverrides;
  includeInactivePlatforms?: boolean;
}): SkuPlatformMatrixResult {
  const lowMarginThreshold =
    input.lowMarginThreshold !== undefined &&
    Number.isFinite(input.lowMarginThreshold)
      ? Math.max(0, Math.min(100, input.lowMarginThreshold))
      : 15;
  const defaultTaxRateOnCost =
    input.defaultTaxRateOnCost !== undefined &&
    Number.isFinite(input.defaultTaxRateOnCost)
      ? Math.max(0, input.defaultTaxRateOnCost)
      : 10;
  const taxBaseMode = input.taxBaseMode ?? "cost";
  const volumetricConfig = input.volumetricConfig;
  const freeShippingOverrides = input.freeShippingOverrides;

  const targetPlatforms = input.includeInactivePlatforms
    ? input.platforms
    : input.platforms.filter((p) => p.active);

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

  const priceMap = new Map<string, ProductPlatformPriceDTO>();
  for (const saved of input.savedPrices) {
    if (saved.salePrice > 0) {
      priceMap.set(`${saved.productId}:${saved.platformId}`, saved);
    }
  }

  let fullyPricedProductsCount = 0;
  let lossCellsCount = 0;
  let aboveCompetitorCellsCount = 0;
  let belowMinMarginCellsCount = 0;

  const rows: SkuComparisonRowDTO[] = input.products.map((product) => {
    const cellsByPlatformId: Record<number, SkuPlatformCellDTO> = {};
    let pricedPlatformsCount = 0;
    let bestPlatformId: number | null = null;
    let bestMargin = -Infinity;
    let worstPlatformId: number | null = null;
    let worstMargin = Infinity;
    let hasLoss = false;
    let hasAboveCompetitor = false;
    let hasBelowMinMargin = false;

    for (const platform of targetPlatforms) {
      const saved = priceMap.get(`${product.id}:${platform.id}`);

      if (!saved || saved.salePrice <= 0) {
        cellsByPlatformId[platform.id] = {
          platformId: platform.id,
          platformName: platform.name,
          platformColor: platform.color,
          priced: false,
          salePrice: 0,
          freightValue: 0,
          feeValue: 0,
          netProfit: 0,
          profitMarginPercent: 0,
          markupPercent: 0,
          markupFactor: 0,
          status: "unpriced",
          aboveCompetitor: false,
          competitorDiffValue: null,
          competitorDiffPercent: null,
          belowMinMargin: false,
        };
        continue;
      }

      const freight = resolveFreightValue({
        platform,
        shippingTableId: saved.shippingTableId,
        shippingTableById,
        ownerPlatformByTableId,
        product,
        salePrice: saved.salePrice,
        customFreight: saved.customFreight,
        offerOptionalFreeShipping: saved.offerOptionalFreeShipping,
        fallbackFreight: 0,
        volumetricConfig,
        freeShippingOverrides,
      });

      const feeTable = resolveFeeTableForSelection(
        platform,
        saved.feeTableId,
        feeTableById
      );

      const calc = calculatePricingRow({
        costPrice: product.effectiveCostPrice,
        salePrice: saved.salePrice,
        commissionRate: platform.commissionRate,
        fixedFee: platform.fixedFee,
        feeTable,
        freight,
        taxRateOnCost: defaultTaxRateOnCost,
        taxBaseMode,
      });

      const status = classifyMargin(
        calc.netProfit,
        calc.profitMarginPercent,
        lowMarginThreshold
      );

      let aboveCompetitor = false;
      let competitorDiffValue: number | null = null;
      let competitorDiffPercent: number | null = null;

      if (product.competitorPrice !== null && product.competitorPrice > 0) {
        competitorDiffValue = round2(calc.salePrice - product.competitorPrice);
        competitorDiffPercent = round2(
          (competitorDiffValue / product.competitorPrice) * 100
        );
        aboveCompetitor = competitorDiffValue > 0.005;
      }

      const belowMinMargin =
        product.minMarginPercent !== null &&
        calc.profitMarginPercent < product.minMarginPercent;

      pricedPlatformsCount += 1;
      if (calc.netProfit < 0) {
        hasLoss = true;
        lossCellsCount += 1;
      }
      if (aboveCompetitor) {
        hasAboveCompetitor = true;
        aboveCompetitorCellsCount += 1;
      }
      if (belowMinMargin) {
        hasBelowMinMargin = true;
        belowMinMarginCellsCount += 1;
      }

      if (calc.profitMarginPercent > bestMargin) {
        bestMargin = calc.profitMarginPercent;
        bestPlatformId = platform.id;
      }
      if (calc.profitMarginPercent < worstMargin) {
        worstMargin = calc.profitMarginPercent;
        worstPlatformId = platform.id;
      }

      cellsByPlatformId[platform.id] = {
        platformId: platform.id,
        platformName: platform.name,
        platformColor: platform.color,
        priced: true,
        salePrice: calc.salePrice,
        freightValue: calc.freightValue,
        feeValue: calc.feeValue,
        netProfit: calc.netProfit,
        profitMarginPercent: calc.profitMarginPercent,
        markupPercent: calc.markupPercent,
        markupFactor: calc.markupFactor,
        status,
        aboveCompetitor,
        competitorDiffValue,
        competitorDiffPercent,
        belowMinMargin,
      };
    }

    if (
      targetPlatforms.length > 0 &&
      pricedPlatformsCount === targetPlatforms.length
    ) {
      fullyPricedProductsCount += 1;
    }

    if (pricedPlatformsCount <= 1) {
      worstPlatformId = null;
    }

    return {
      product,
      cellsByPlatformId,
      pricedPlatformsCount,
      bestPlatformId,
      worstPlatformId,
      hasLoss,
      hasAboveCompetitor,
      hasBelowMinMargin,
    };
  });

  return {
    platforms: targetPlatforms,
    rows,
    summary: {
      totalProducts: input.products.length,
      totalPlatforms: targetPlatforms.length,
      fullyPricedProductsCount,
      lossCellsCount,
      aboveCompetitorCellsCount,
      belowMinMarginCellsCount,
    },
  };
}
