import {
  resolveFeeTableForSelection,
  type FeeTableCalculationInput,
} from "./fees";
import { calculatePricingRow, type AdjustmentMode } from "./pricing";
import {
  resolvePlatformShippingCost,
  type FreeShippingOverrides,
} from "./shipping";
import type {
  PricingCalculationMode,
  TaxBaseMode,
  VolumetricConfig,
} from "./system-parameters-shared";
import type {
  FeeTableDTO,
  PlatformDTO,
  PricingTableDTO,
  ProductDTO,
  ProductPlatformPriceDTO,
  ShippingTableDTO,
  SpecialNegotiationDTO,
} from "./serializers";

export type PlatformWithShippingDTO = PlatformDTO & {
  shippingTables: ShippingTableDTO[];
  feeTables?: FeeTableDTO[];
};

export type MarginHealthStatus = "negative" | "low" | "healthy";

export type NegotiationValidityStatus =
  | "vigente"
  | "vence_em_breve"
  | "futura"
  | "expirada"
  | "inativa";

export type ManagerAlertSeverity = "critical" | "warning" | "info";

export interface ProductPlatformReportRow {
  key: string;
  productId: number;
  sku: string;
  ean: string | null;
  productName: string;
  brand: string | null;
  category: string | null;
  supplier: string | null;
  competitorPrice: number | null;
  minMarginPercent: number | null;
  aboveCompetitor: boolean;
  belowMinMargin: boolean;
  isKit: boolean;
  costSource: ProductDTO["costSource"];
  platformId: number;
  platformName: string;
  platformColor: string;
  platformLogoDataUrl: string | null;
  sourceLabel: string;
  pricingTableId: number | null;
  costPrice: number;
  baseCostPrice: number;
  salePrice: number;
  feeValue: number;
  freightValue: number;
  otherAdditionsValue: number;
  otherDiscountsValue: number;
  grossProfit: number;
  netProfit: number;
  profitMarginPercent: number;
  markupPercent: number;
  markupFactor: number;
  status: MarginHealthStatus;
}

export interface PlatformReportMetric {
  platformId: number;
  platformName: string;
  platformColor: string;
  platformLogoDataUrl: string | null;
  active: boolean;
  commissionRate: number;
  fixedFee: number;
  shippingTableCount: number;
  pricedCount: number;
  unpricedCount: number;
  averageSalePrice: number;
  averageCost: number;
  averageFee: number;
  averageFreight: number;
  averageGrossProfit: number;
  averageNetProfit: number;
  averageMarginPercent: number;
  minMarginPercent: number | null;
  maxMarginPercent: number | null;
  negativeProfitCount: number;
  lowMarginCount: number;
  healthyCount: number;
}

export interface PricingTableReportMetric {
  tableId: number;
  tableName: string;
  description: string | null;
  platformId: number;
  platformName: string;
  platformColor: string;
  platformLogoDataUrl: string | null;
  tableTypeName: string | null;
  pricingTypeName: string | null;
  createdByName: string | null;
  updatedAt: string;
  itemCount: number;
  pricedItemCount: number;
  pricingMode: PricingCalculationMode;
  targetMargin: number;
  enableOtherAdditions: boolean;
  enableOtherDiscounts: boolean;
  averageSalePrice: number;
  averageNetProfit: number;
  averageMarginPercent: number;
  negativeProfitCount: number;
  lowMarginCount: number;
  healthyCount: number;
  rows: ProductPlatformReportRow[];
}

export interface NegotiationReportRow {
  id: number;
  productId: number;
  sku: string;
  ean: string | null;
  productName: string;
  supplier: string | null;
  purchasePrice: number;
  baseCostPrice: number;
  unitSavings: number;
  discountPercent: number;
  validFrom: string | null;
  validUntil: string | null;
  active: boolean;
  status: NegotiationValidityStatus;
  daysRemaining: number | null;
}

export interface ManagerAlertItem {
  id: string;
  severity: ManagerAlertSeverity;
  title: string;
  description: string;
  count: number;
  href: string;
  actionLabel: string;
}

export interface ManagerReportSummary {
  totalProducts: number;
  simpleProductsCount: number;
  kitsCount: number;
  productsZeroCostCount: number;
  productsWithoutEanCount: number;
  productsWithoutDimensionsCount: number;
  activePlatformsCount: number;
  totalPlatformsCount: number;
  totalPricingTablesCount: number;
  pricedEntriesCount: number;
  uniquePricedProductsCount: number;
  pricingCoveragePercent: number;
  averageNetMarginPercent: number;
  averageNetProfit: number;
  negativeProfitCount: number;
  lowMarginCount: number;
  healthyMarginCount: number;
  activeNegotiationsCount: number;
  expiringNegotiationsCount: number;
  expiredNegotiationsCount: number;
  totalUnitSavings: number;
  averageDiscountPercent: number;
}

export interface ManagerReportData {
  lowMarginThreshold: number;
  summary: ManagerReportSummary;
  platformMetrics: PlatformReportMetric[];
  productRows: ProductPlatformReportRow[];
  pricingTableMetrics: PricingTableReportMetric[];
  negotiationMetrics: NegotiationReportRow[];
  alerts: ManagerAlertItem[];
  unpricedProducts: ProductDTO[];
  zeroCostProducts: ProductDTO[];
  productsWithoutEan: ProductDTO[];
}

export interface BuildManagerReportInput {
  products: ProductDTO[];
  platforms: PlatformWithShippingDTO[];
  savedPrices: ProductPlatformPriceDTO[];
  pricingTables: PricingTableDTO[];
  negotiations: SpecialNegotiationDTO[];
  lowMarginThreshold?: number;
  expiringDaysWindow?: number;
  defaultTaxRateOnCost?: number;
  taxBaseMode?: TaxBaseMode;
  volumetricConfig?: VolumetricConfig;
  freeShippingOverrides?: FreeShippingOverrides;
  now?: Date;
}

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

function averageOf(values: number[]): number {
  if (values.length === 0) return 0;
  const total = values.reduce((sum, item) => sum + item, 0);
  return round2(total / values.length);
}

export function classifyMargin(
  netProfit: number,
  profitMarginPercent: number,
  lowMarginThreshold: number
): MarginHealthStatus {
  if (netProfit < 0) {
    return "negative";
  }
  if (profitMarginPercent < lowMarginThreshold) {
    return "low";
  }
  return "healthy";
}

export function resolveFreightValue(params: {
  platform: PlatformWithShippingDTO | undefined;
  shippingTableId: number | null;
  shippingTableById: Map<number, ShippingTableDTO>;
  ownerPlatformByTableId: Map<number, PlatformWithShippingDTO>;
  product: ProductDTO;
  salePrice: number;
  customFreight: number | null;
  offerOptionalFreeShipping: boolean;
  fallbackFreight: number;
  volumetricConfig?: VolumetricConfig;
  freeShippingOverrides?: FreeShippingOverrides;
}): number {
  const {
    platform,
    shippingTableId,
    shippingTableById,
    ownerPlatformByTableId,
    product,
    salePrice,
    customFreight,
    offerOptionalFreeShipping,
    fallbackFreight,
    volumetricConfig,
    freeShippingOverrides,
  } = params;

  if (customFreight !== null && customFreight !== undefined) {
    return round2(Math.max(0, customFreight));
  }

  if (salePrice <= 0) {
    return round2(Math.max(0, fallbackFreight));
  }

  const explicitTable =
    shippingTableId !== null
      ? shippingTableById.get(shippingTableId)
      : undefined;

  const ownerPlatform =
    (explicitTable ? ownerPlatformByTableId.get(explicitTable.id) : undefined) ??
    platform;

  if (!explicitTable && (!ownerPlatform || ownerPlatform.shippingTables.length === 0)) {
    return round2(Math.max(0, fallbackFreight));
  }

  const standardTable =
    explicitTable?.shippingType === "frete_gratis_opcional"
      ? ownerPlatform?.shippingTables.find(
          (t) => t.active && t.shippingType === "padrao"
        ) ?? explicitTable
      : explicitTable ??
        ownerPlatform?.shippingTables.find(
          (t) => t.active && t.shippingType !== "frete_gratis_opcional"
        ) ??
        ownerPlatform?.shippingTables[0] ??
        null;

  const optionalFreeShippingTable =
    ownerPlatform?.shippingTables.find(
      (t) => t.active && t.shippingType === "frete_gratis_opcional"
    ) ?? standardTable;

  if (!standardTable && !optionalFreeShippingTable) {
    return round2(Math.max(0, fallbackFreight));
  }

  const lookup = resolvePlatformShippingCost({
    standardTable: standardTable
      ? { meta: standardTable, rules: standardTable.rules }
      : null,
    optionalFreeShippingTable: optionalFreeShippingTable
      ? {
          meta: optionalFreeShippingTable,
          rules: optionalFreeShippingTable.rules,
        }
      : null,
    offerOptionalFreeShipping,
    freeShippingOverrides,
    input: {
      price: salePrice,
      weightKg: product.weight,
      widthCm: product.width,
      lengthCm: product.length,
      heightCm: product.height,
      useVolumetricWeight: volumetricConfig?.useVolumetricWeight,
      volumetricDivisor: volumetricConfig?.volumetricDivisor,
    },
  });

  if (lookup.matched && lookup.finalCost !== null) {
    return round2(lookup.finalCost);
  }

  return round2(Math.max(0, fallbackFreight));
}

function diffIsoDatesInDays(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 0;
  return Math.round((toMs - fromMs) / 86_400_000);
}

function classifyNegotiationStatus(
  neg: SpecialNegotiationDTO,
  todayStr: string,
  expiringDaysWindow: number
): { status: NegotiationValidityStatus; daysRemaining: number | null } {
  if (!neg.active) {
    return { status: "inativa", daysRemaining: null };
  }

  if (neg.validUntil && neg.validUntil < todayStr) {
    return {
      status: "expirada",
      daysRemaining: diffIsoDatesInDays(todayStr, neg.validUntil),
    };
  }

  if (neg.validFrom && neg.validFrom > todayStr) {
    return {
      status: "futura",
      daysRemaining: neg.validUntil
        ? diffIsoDatesInDays(todayStr, neg.validUntil)
        : null,
    };
  }

  if (neg.validUntil) {
    const daysRemaining = diffIsoDatesInDays(todayStr, neg.validUntil);
    return {
      status:
        daysRemaining <= expiringDaysWindow ? "vence_em_breve" : "vigente",
      daysRemaining,
    };
  }

  return { status: "vigente", daysRemaining: null };
}

export function buildManagerReport(
  input: BuildManagerReportInput
): ManagerReportData {
  const lowMarginThreshold =
    input.lowMarginThreshold !== undefined
      ? Math.max(0, Math.min(100, Number(input.lowMarginThreshold) || 0))
      : 15;
  const expiringDaysWindow =
    input.expiringDaysWindow !== undefined
      ? Math.max(1, Math.floor(input.expiringDaysWindow))
      : 15;
  const defaultTaxRateOnCost =
    input.defaultTaxRateOnCost !== undefined
      ? Math.max(0, Number(input.defaultTaxRateOnCost) || 0)
      : 10;
  const taxBaseMode = input.taxBaseMode ?? "cost";
  const volumetricConfig = input.volumetricConfig;
  const freeShippingOverrides = input.freeShippingOverrides;
  const now = input.now ?? new Date();
  const todayStr = now.toISOString().slice(0, 10);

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

  // 1. Preços atuais salvos por produto/plataforma
  const productRows: ProductPlatformReportRow[] = [];
  const pricedProductIds = new Set<number>();

  for (const saved of input.savedPrices) {
    if (saved.salePrice <= 0) continue;
    const product = productById.get(saved.productId);
    const platform = platformById.get(saved.platformId);
    if (!product || !platform) continue;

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
    const aboveCompetitor =
      product.competitorPrice !== null &&
      product.competitorPrice > 0 &&
      calc.salePrice > product.competitorPrice + 0.005;
    const belowMinMargin =
      product.minMarginPercent !== null &&
      calc.profitMarginPercent < product.minMarginPercent;

    pricedProductIds.add(product.id);

    productRows.push({
      key: `current-${platform.id}-${product.id}`,
      productId: product.id,
      sku: product.sku,
      ean: product.ean,
      productName: product.name,
      brand: product.brand,
      category: product.category,
      supplier: product.supplier,
      competitorPrice: product.competitorPrice,
      minMarginPercent: product.minMarginPercent,
      aboveCompetitor,
      belowMinMargin,
      isKit: product.isKit,
      costSource: product.costSource,
      platformId: platform.id,
      platformName: platform.name,
      platformColor: platform.color,
      platformLogoDataUrl: platform.logoDataUrl ?? null,
      sourceLabel: platform.name,
      pricingTableId: null,
      costPrice: calc.costPrice,
      baseCostPrice: product.costPrice,
      salePrice: calc.salePrice,
      feeValue: calc.feeValue,
      freightValue: calc.freightValue,
      otherAdditionsValue: calc.otherAdditionsValue,
      otherDiscountsValue: calc.otherDiscountsValue,
      grossProfit: calc.grossProfit,
      netProfit: calc.netProfit,
      profitMarginPercent: calc.profitMarginPercent,
      markupPercent: calc.markupPercent,
      markupFactor: calc.markupFactor,
      status,
    });
  }

  // 2. Métricas por plataforma
  const rowsByPlatform = new Map<number, ProductPlatformReportRow[]>();
  for (const row of productRows) {
    const bucket = rowsByPlatform.get(row.platformId);
    if (bucket) {
      bucket.push(row);
    } else {
      rowsByPlatform.set(row.platformId, [row]);
    }
  }

  const totalProducts = input.products.length;
  const platformMetrics: PlatformReportMetric[] = input.platforms.map(
    (platform) => {
      const rows = rowsByPlatform.get(platform.id) ?? [];
      const pricedProductCountForPlatform = new Set(
        rows.map((r) => r.productId)
      ).size;

      let negativeProfitCount = 0;
      let lowMarginCount = 0;
      let healthyCount = 0;
      for (const row of rows) {
        if (row.status === "negative") negativeProfitCount += 1;
        else if (row.status === "low") lowMarginCount += 1;
        else healthyCount += 1;
      }

      const margins = rows.map((r) => r.profitMarginPercent);

      return {
        platformId: platform.id,
        platformName: platform.name,
        platformColor: platform.color,
        platformLogoDataUrl: platform.logoDataUrl ?? null,
        active: platform.active,
        commissionRate: platform.commissionRate,
        fixedFee: platform.fixedFee,
        shippingTableCount:
          platform.shippingTableCount ?? platform.shippingTables.length,
        pricedCount: rows.length,
        unpricedCount: Math.max(0, totalProducts - pricedProductCountForPlatform),
        averageSalePrice: averageOf(rows.map((r) => r.salePrice)),
        averageCost: averageOf(rows.map((r) => r.costPrice)),
        averageFee: averageOf(rows.map((r) => r.feeValue)),
        averageFreight: averageOf(rows.map((r) => r.freightValue)),
        averageGrossProfit: averageOf(rows.map((r) => r.grossProfit)),
        averageNetProfit: averageOf(rows.map((r) => r.netProfit)),
        averageMarginPercent: averageOf(margins),
        minMarginPercent: margins.length > 0 ? Math.min(...margins) : null,
        maxMarginPercent: margins.length > 0 ? Math.max(...margins) : null,
        negativeProfitCount,
        lowMarginCount,
        healthyCount,
      };
    }
  );

  // 3. Avaliação das Tabelas Criadas
  const pricingTableMetrics: PricingTableReportMetric[] =
    input.pricingTables.map((table) => {
      const platform = platformById.get(table.platformId);
      const tableRows: ProductPlatformReportRow[] = [];

      for (const item of table.items) {
        if (item.salePrice <= 0) continue;
        const product = productById.get(item.productId);
        if (!product) continue;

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

        const otherAdditions = table.enableOtherAdditions
          ? item.otherAdditions ?? table.defaultOtherAdditions
          : 0;
        const otherDiscounts = table.enableOtherDiscounts
          ? item.otherDiscounts ?? table.defaultOtherDiscounts
          : 0;

        const feeTable = resolveFeeTableForSelection(
          platform,
          table.feeTableId,
          feeTableById
        );

        const calc = calculatePricingRow({
          costPrice: product.effectiveCostPrice,
          salePrice: item.salePrice,
          commissionRate: table.commissionRate,
          fixedFee: table.fixedFee,
          feeTable,
          freight,
          taxRateOnCost: table.taxRateOnCost,
          taxBaseMode,
          otherAdditions,
          otherAdditionsType: table.otherAdditionsType as AdjustmentMode,
          otherDiscounts,
          otherDiscountsType: table.otherDiscountsType as AdjustmentMode,
        });

        const status = classifyMargin(
          calc.netProfit,
          calc.profitMarginPercent,
          lowMarginThreshold
        );
        const aboveCompetitor =
          product.competitorPrice !== null &&
          product.competitorPrice > 0 &&
          calc.salePrice > product.competitorPrice + 0.005;
        const belowMinMargin =
          product.minMarginPercent !== null &&
          calc.profitMarginPercent < product.minMarginPercent;

        tableRows.push({
          key: `table-${table.id}-${product.id}`,
          productId: product.id,
          sku: product.sku,
          ean: product.ean,
          productName: product.name,
          brand: product.brand,
          category: product.category,
          supplier: product.supplier,
          competitorPrice: product.competitorPrice,
          minMarginPercent: product.minMarginPercent,
          aboveCompetitor,
          belowMinMargin,
          isKit: product.isKit,
          costSource: product.costSource,
          platformId: table.platformId,
          platformName: table.platform.name,
          platformColor: table.platform.color,
          platformLogoDataUrl: platform?.logoDataUrl ?? null,
          sourceLabel: table.name,
          pricingTableId: table.id,
          costPrice: calc.costPrice,
          baseCostPrice: product.costPrice,
          salePrice: calc.salePrice,
          feeValue: calc.feeValue,
          freightValue: calc.freightValue,
          otherAdditionsValue: calc.otherAdditionsValue,
          otherDiscountsValue: calc.otherDiscountsValue,
          grossProfit: calc.grossProfit,
          netProfit: calc.netProfit,
          profitMarginPercent: calc.profitMarginPercent,
          markupPercent: calc.markupPercent,
          markupFactor: calc.markupFactor,
          status,
        });
      }

      let negativeProfitCount = 0;
      let lowMarginCount = 0;
      let healthyCount = 0;
      for (const row of tableRows) {
        if (row.status === "negative") negativeProfitCount += 1;
        else if (row.status === "low") lowMarginCount += 1;
        else healthyCount += 1;
      }

      return {
        tableId: table.id,
        tableName: table.name,
        description: table.description,
        platformId: table.platformId,
        platformName: table.platform.name,
        platformColor: table.platform.color,
        platformLogoDataUrl: platform?.logoDataUrl ?? null,
        tableTypeName: table.tableTypeName,
        pricingTypeName: table.pricingTypeName,
        createdByName: table.createdByName,
        updatedAt: table.updatedAt,
        itemCount: table.itemCount || table.items.length,
        pricedItemCount: tableRows.length,
        pricingMode: table.pricingMode,
        targetMargin: table.targetMargin,
        enableOtherAdditions: table.enableOtherAdditions,
        enableOtherDiscounts: table.enableOtherDiscounts,
        averageSalePrice: averageOf(tableRows.map((r) => r.salePrice)),
        averageNetProfit: averageOf(tableRows.map((r) => r.netProfit)),
        averageMarginPercent: averageOf(
          tableRows.map((r) => r.profitMarginPercent)
        ),
        negativeProfitCount,
        lowMarginCount,
        healthyCount,
        rows: tableRows,
      };
    });

  // 4. Condições Comerciais
  const negotiationMetrics: NegotiationReportRow[] = input.negotiations.map(
    (neg) => {
      const product = productById.get(neg.productId);
      const baseCostPrice = round2(
        Math.max(0, product?.costPrice ?? neg.product.costPrice ?? 0)
      );
      const purchasePrice = round2(Math.max(0, neg.purchasePrice));
      const unitSavings =
        baseCostPrice > 0
          ? round2(Math.max(0, baseCostPrice - purchasePrice))
          : 0;
      const discountPercent =
        baseCostPrice > 0 && purchasePrice < baseCostPrice
          ? round2(((baseCostPrice - purchasePrice) / baseCostPrice) * 100)
          : 0;
      const { status, daysRemaining } = classifyNegotiationStatus(
        neg,
        todayStr,
        expiringDaysWindow
      );

      return {
        id: neg.id,
        productId: neg.productId,
        sku: neg.product.sku,
        ean: product?.ean ?? neg.product.ean ?? null,
        productName: neg.product.name,
        supplier: neg.supplier,
        purchasePrice,
        baseCostPrice,
        unitSavings,
        discountPercent,
        validFrom: neg.validFrom,
        validUntil: neg.validUntil,
        active: neg.active,
        status,
        daysRemaining,
      };
    }
  );

  // 5. Auditoria de catálogo e alertas
  const simpleProductsCount = input.products.filter((p) => !p.isKit).length;
  const kitsCount = input.products.filter((p) => p.isKit).length;
  const zeroCostProducts = input.products.filter(
    (p) => p.effectiveCostPrice <= 0
  );
  const productsWithoutEan = input.products.filter(
    (p) => !p.ean || p.ean.trim() === ""
  );
  const productsWithoutDimensionsCount = input.products.filter(
    (p) => p.width === null || p.length === null || p.height === null
  ).length;
  const unpricedProducts = input.products.filter(
    (p) => !pricedProductIds.has(p.id)
  );

  let negativeProfitCount = 0;
  let lowMarginCount = 0;
  let healthyMarginCount = 0;
  for (const row of productRows) {
    if (row.status === "negative") negativeProfitCount += 1;
    else if (row.status === "low") lowMarginCount += 1;
    else healthyMarginCount += 1;
  }

  const activeNegs = negotiationMetrics.filter(
    (n) => n.status === "vigente" || n.status === "vence_em_breve"
  );
  const expiringNegotiationsCount = negotiationMetrics.filter(
    (n) => n.status === "vence_em_breve"
  ).length;
  const expiredNegotiationsCount = negotiationMetrics.filter(
    (n) => n.status === "expirada"
  ).length;

  const totalUnitSavings = round2(
    activeNegs.reduce((sum, n) => sum + n.unitSavings, 0)
  );
  const activeNegsWithDiscount = activeNegs.filter((n) => n.discountPercent > 0);
  const averageDiscountPercent = averageOf(
    activeNegsWithDiscount.map((n) => n.discountPercent)
  );

  const uniquePricedProductsCount = pricedProductIds.size;
  const pricingCoveragePercent =
    totalProducts > 0
      ? round2((uniquePricedProductsCount / totalProducts) * 100)
      : 0;

  const alerts: ManagerAlertItem[] = [];

  if (negativeProfitCount > 0) {
    alerts.push({
      id: "negative-profit",
      severity: "critical",
      title: "Itens com prejuízo (Lucro Líq. < R$ 0)",
      description: `${negativeProfitCount} ${
        negativeProfitCount === 1
          ? "precificação está operando no prejuízo"
          : "precificações estão operando no prejuízo"
      } nos preços atuais salvos.`,
      count: negativeProfitCount,
      href: "/relatorios?tab=produtos&status=negative",
      actionLabel: "Revisar preços",
    });
  }

  if (lowMarginCount > 0) {
    alerts.push({
      id: "low-margin",
      severity: "warning",
      title: `Itens com margem abaixo de ${lowMarginThreshold}%`,
      description: `${lowMarginCount} ${
        lowMarginCount === 1 ? "item apresenta" : "itens apresentam"
      } margem líquida positiva porém inferior ao piso de ${lowMarginThreshold}%.`,
      count: lowMarginCount,
      href: "/relatorios?tab=produtos&status=low",
      actionLabel: "Ver margens baixas",
    });
  }

  const aboveCompetitorCount = productRows.filter(
    (r) => r.aboveCompetitor
  ).length;
  if (aboveCompetitorCount > 0) {
    alerts.push({
      id: "above-competitor",
      severity: "warning",
      title: "Preços acima da concorrência",
      description: `${aboveCompetitorCount} precificação(ões) estão acima do preço de concorrente cadastrado.`,
      count: aboveCompetitorCount,
      href: "/precificacao/matriz",
      actionLabel: "Comparar na Matriz",
    });
  }

  const belowMinMarginCount = productRows.filter(
    (r) => r.belowMinMargin
  ).length;
  if (belowMinMarginCount > 0) {
    alerts.push({
      id: "below-min-margin",
      severity: "warning",
      title: "Itens abaixo da margem mínima do SKU",
      description: `${belowMinMarginCount} precificação(ões) estão abaixo da margem mínima definida no produto.`,
      count: belowMinMarginCount,
      href: "/precificacao/matriz",
      actionLabel: "Revisar na Matriz",
    });
  }

  if (zeroCostProducts.length > 0) {
    alerts.push({
      id: "zero-cost",
      severity: "warning",
      title: "Produtos com custo zerado (R$ 0,00)",
      description: `${zeroCostProducts.length} ${
        zeroCostProducts.length === 1
          ? "produto está sem custo efetivo"
          : "produtos estão sem custo efetivo"
      }, o que distorce o cálculo de lucro.`,
      count: zeroCostProducts.length,
      href: "/produtos",
      actionLabel: "Atualizar custos",
    });
  }

  if (expiringNegotiationsCount > 0) {
    alerts.push({
      id: "expiring-negotiations",
      severity: "warning",
      title: "Condições comerciais vencendo em breve",
      description: `${expiringNegotiationsCount} ${
        expiringNegotiationsCount === 1
          ? "condição comercial vence"
          : "condições comerciais vencem"
      } nos próximos ${expiringDaysWindow} dias.`,
      count: expiringNegotiationsCount,
      href: "/relatorios?tab=condicoes",
      actionLabel: "Conferir validade",
    });
  }

  if (expiredNegotiationsCount > 0) {
    alerts.push({
      id: "expired-negotiations",
      severity: "warning",
      title: "Condições comerciais ativas já expiradas",
      description: `${expiredNegotiationsCount} ${
        expiredNegotiationsCount === 1
          ? "condição permanece ativa porém expirada"
          : "condições permanecem ativas porém expiradas"
      } — o custo voltou ao preço base.`,
      count: expiredNegotiationsCount,
      href: "/produtos/negociacoes",
      actionLabel: "Gerenciar condições",
    });
  }

  if (unpricedProducts.length > 0) {
    alerts.push({
      id: "unpriced-products",
      severity: "info",
      title: "Produtos sem preço de venda configurado",
      description: `${unpricedProducts.length} de ${totalProducts} produtos ainda não possuem preço salvo em nenhuma plataforma.`,
      count: unpricedProducts.length,
      href: "/calculadora",
      actionLabel: "Precificar agora",
    });
  }

  if (productsWithoutEan.length > 0) {
    alerts.push({
      id: "missing-ean",
      severity: "info",
      title: "Produtos sem EAN cadastrado",
      description: `${productsWithoutEan.length} ${
        productsWithoutEan.length === 1
          ? "produto está sem código de barras (EAN)"
          : "produtos estão sem código de barras (EAN)"
      }.`,
      count: productsWithoutEan.length,
      href: "/produtos",
      actionLabel: "Completar catálogo",
    });
  }

  return {
    lowMarginThreshold,
    summary: {
      totalProducts,
      simpleProductsCount,
      kitsCount,
      productsZeroCostCount: zeroCostProducts.length,
      productsWithoutEanCount: productsWithoutEan.length,
      productsWithoutDimensionsCount,
      activePlatformsCount: input.platforms.filter((p) => p.active).length,
      totalPlatformsCount: input.platforms.length,
      totalPricingTablesCount: input.pricingTables.length,
      pricedEntriesCount: productRows.length,
      uniquePricedProductsCount,
      pricingCoveragePercent,
      averageNetMarginPercent: averageOf(
        productRows.map((r) => r.profitMarginPercent)
      ),
      averageNetProfit: averageOf(productRows.map((r) => r.netProfit)),
      negativeProfitCount,
      lowMarginCount,
      healthyMarginCount,
      activeNegotiationsCount: activeNegs.length,
      expiringNegotiationsCount,
      expiredNegotiationsCount,
      totalUnitSavings,
      averageDiscountPercent,
    },
    platformMetrics,
    productRows,
    pricingTableMetrics,
    negotiationMetrics,
    alerts,
    unpricedProducts,
    zeroCostProducts,
    productsWithoutEan,
  };
}
