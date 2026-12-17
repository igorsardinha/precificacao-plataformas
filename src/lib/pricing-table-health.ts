import {
  resolveFeeTableForSelection,
  type FeeTableCalculationInput,
} from "./fees";
import { resolveFreightValue, type PlatformWithShippingDTO } from "./manager-reports";
import {
  calculatePricingRow,
  suggestSalePrice,
  type AdjustmentMode,
} from "./pricing";
import type {
  PricingTableDTO,
  ProductDTO,
  ShippingTableDTO,
} from "./serializers";
import type { FreeShippingOverrides } from "./shipping";
import type {
  PriceRoundingMode,
  TaxBaseMode,
  VolumetricConfig,
} from "./system-parameters-shared";

export interface PricingTableStalenessDTO {
  isStale: boolean;
  affectedItemCount: number;
  costIncreasedCount: number;
  costDecreasedCount: number;
  negativeMarginCount: number;
  maxCostDelta: number;
  affectedSkus: string[];
}

export interface RecalculatedPricingItemResult {
  productId: number;
  salePrice: number;
  customFreight: number | null;
  offerOptionalFreeShipping: boolean;
  otherAdditions: number | null;
  otherDiscounts: number | null;
  snapshotCostPrice: number;
  priceChanged: boolean;
}

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

function buildPlatformLookups(
  platformsWithShipping?: Map<number, PlatformWithShippingDTO>
) {
  const shippingTableById = new Map<number, ShippingTableDTO>();
  const ownerPlatformByTableId = new Map<number, PlatformWithShippingDTO>();
  const feeTableById = new Map<number, FeeTableCalculationInput>();

  if (platformsWithShipping) {
    for (const platform of platformsWithShipping.values()) {
      for (const shippingTable of platform.shippingTables) {
        shippingTableById.set(shippingTable.id, shippingTable);
        ownerPlatformByTableId.set(shippingTable.id, platform);
      }
      for (const feeTable of platform.feeTables ?? []) {
        feeTableById.set(feeTable.id, { meta: feeTable, rules: feeTable.rules });
      }
    }
  }

  return { shippingTableById, ownerPlatformByTableId, feeTableById };
}

export function evaluatePricingTableStaleness(
  table: PricingTableDTO,
  productsById: Map<number, ProductDTO>,
  platformsWithShipping?: Map<number, PlatformWithShippingDTO>,
  volumetricConfig?: VolumetricConfig,
  taxBaseMode?: TaxBaseMode,
  freeShippingOverrides?: FreeShippingOverrides
): PricingTableStalenessDTO {
  const { shippingTableById, ownerPlatformByTableId, feeTableById } =
    buildPlatformLookups(platformsWithShipping);
  const platform = platformsWithShipping?.get(table.platformId);
  const feeTable = resolveFeeTableForSelection(
    platform,
    table.feeTableId,
    feeTableById
  );

  const otherAdditionsMode: AdjustmentMode =
    table.otherAdditionsType === "percent" ? "percent" : "fixed";
  const otherDiscountsMode: AdjustmentMode =
    table.otherDiscountsType === "percent" ? "percent" : "fixed";

  let affectedItemCount = 0;
  let costIncreasedCount = 0;
  let costDecreasedCount = 0;
  let negativeMarginCount = 0;
  let maxCostDelta = 0;
  const affectedSkus: string[] = [];

  for (const item of table.items) {
    const product = productsById.get(item.productId);
    if (!product) continue;

    let itemChanged = false;
    let delta = 0;

    if (item.snapshotCostPrice !== null && item.snapshotCostPrice !== undefined) {
      delta = round2(product.effectiveCostPrice - item.snapshotCostPrice);
      if (Math.abs(delta) >= 0.01) {
        itemChanged = true;
      }
    } else {
      // Tabelas antigas (sem snapshotCostPrice): compara se o produto foi atualizado
      // após a última atualização da tabela ou possui condição comercial divergente do custo base
      const negDiff = round2(product.effectiveCostPrice - product.costPrice);
      if (product.updatedAt > table.updatedAt || Math.abs(negDiff) >= 0.01) {
        itemChanged = true;
        delta = negDiff;
      }
    }

    if (itemChanged) {
      affectedItemCount += 1;
      if (delta > 0) costIncreasedCount += 1;
      else if (delta < 0) costDecreasedCount += 1;
      if (Math.abs(delta) > maxCostDelta) {
        maxCostDelta = round2(Math.abs(delta));
      }
      if (affectedSkus.length < 5) {
        affectedSkus.push(product.sku);
      }
    }

    const freight = resolveFreightValue({
      platform,
      shippingTableId: table.shippingTableId,
      shippingTableById,
      ownerPlatformByTableId,
      product,
      salePrice: item.salePrice,
      customFreight: item.customFreight,
      offerOptionalFreeShipping: item.offerOptionalFreeShipping,
      fallbackFreight: table.defaultFreight,
      volumetricConfig,
      freeShippingOverrides,
    });

    const additionsRaw = table.enableOtherAdditions
      ? (item.otherAdditions ?? table.defaultOtherAdditions)
      : 0;
    const discountsRaw = table.enableOtherDiscounts
      ? (item.otherDiscounts ?? table.defaultOtherDiscounts)
      : 0;

    const calc = calculatePricingRow({
      costPrice: product.effectiveCostPrice,
      salePrice: item.salePrice,
      commissionRate: table.commissionRate,
      fixedFee: table.fixedFee,
      feeTable,
      freight,
      taxRateOnCost: table.taxRateOnCost,
      taxBaseMode,
      otherAdditions: additionsRaw,
      otherAdditionsType: otherAdditionsMode,
      otherDiscounts: discountsRaw,
      otherDiscountsType: otherDiscountsMode,
    });

    if (calc.netProfit < 0) {
      negativeMarginCount += 1;
    }
  }

  return {
    isStale: affectedItemCount > 0,
    affectedItemCount,
    costIncreasedCount,
    costDecreasedCount,
    negativeMarginCount,
    maxCostDelta,
    affectedSkus,
  };
}

export function recalculatePricingTableItems(params: {
  table: PricingTableDTO;
  productsById: Map<number, ProductDTO>;
  platformsWithShipping?: Map<number, PlatformWithShippingDTO>;
  volumetricConfig?: VolumetricConfig;
  roundingMode?: PriceRoundingMode;
  taxBaseMode?: TaxBaseMode;
  freeShippingOverrides?: FreeShippingOverrides;
}): RecalculatedPricingItemResult[] {
  const {
    table,
    productsById,
    platformsWithShipping,
    volumetricConfig,
    roundingMode,
    taxBaseMode,
    freeShippingOverrides,
  } = params;
  const { shippingTableById, ownerPlatformByTableId, feeTableById } =
    buildPlatformLookups(platformsWithShipping);
  const platform = platformsWithShipping?.get(table.platformId);
  const feeTable = resolveFeeTableForSelection(
    platform,
    table.feeTableId,
    feeTableById
  );

  const otherAdditionsMode: AdjustmentMode =
    table.otherAdditionsType === "percent" ? "percent" : "fixed";
  const otherDiscountsMode: AdjustmentMode =
    table.otherDiscountsType === "percent" ? "percent" : "fixed";

  const results: RecalculatedPricingItemResult[] = [];

  for (const item of table.items) {
    const product = productsById.get(item.productId);
    if (!product) continue;

    const additionsRaw = table.enableOtherAdditions
      ? (item.otherAdditions ?? table.defaultOtherAdditions)
      : 0;
    const discountsRaw = table.enableOtherDiscounts
      ? (item.otherDiscounts ?? table.defaultOtherDiscounts)
      : 0;

    const suggested = suggestSalePrice({
      pricingMode: table.pricingMode,
      costPrice: product.effectiveCostPrice,
      targetValue: table.targetMargin,
      commissionRate: table.commissionRate,
      fixedFee: table.fixedFee,
      feeTable,
      taxRateOnCost: table.taxRateOnCost,
      taxBaseMode,
      otherAdditions: additionsRaw,
      otherAdditionsType: otherAdditionsMode,
      otherDiscounts: discountsRaw,
      otherDiscountsType: otherDiscountsMode,
      roundingMode,
      volumetricConfig,
      resolveFreight: (candidateSalePrice) =>
        resolveFreightValue({
          platform,
          shippingTableId: table.shippingTableId,
          shippingTableById,
          ownerPlatformByTableId,
          product,
          salePrice: candidateSalePrice,
          customFreight: item.customFreight,
          offerOptionalFreeShipping: item.offerOptionalFreeShipping,
          fallbackFreight: table.defaultFreight,
          volumetricConfig,
          freeShippingOverrides,
        }),
    });

    const nextSalePrice =
      suggested !== null && suggested > 0 ? round2(suggested) : item.salePrice;

    results.push({
      productId: item.productId,
      salePrice: nextSalePrice,
      customFreight: item.customFreight,
      offerOptionalFreeShipping: item.offerOptionalFreeShipping,
      otherAdditions: item.otherAdditions,
      otherDiscounts: item.otherDiscounts,
      snapshotCostPrice: round2(product.effectiveCostPrice),
      priceChanged: Math.abs(nextSalePrice - item.salePrice) >= 0.01,
    });
  }

  return results;
}
