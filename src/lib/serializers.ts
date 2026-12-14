import type {
  FeeRule,
  FeeTable,
  Platform,
  PricingTable,
  PricingTableItem,
  PricingTableType,
  PricingType,
  Product,
  ProductPlatformPrice,
  ShippingCostRule,
  ShippingTable,
  SpecialNegotiation,
  User,
} from "@prisma/client";
import { normalizeFeeSellerType, type FeeSellerType } from "./fees";
import {
  resolveProductCost,
  type NegotiationRuleInput,
  type ProductCostSource,
} from "./product-cost";
import {
  normalizePricingMode,
  normalizeVolumetricMode,
  type PricingCalculationMode,
  type VolumetricMode,
} from "./system-parameters-shared";

export interface KitItemDTO {
  id: number;
  componentProductId: number;
  quantity: number;
  component: {
    id: number;
    sku: string;
    ean: string | null;
    name: string;
    weight: number;
    width: number | null;
    length: number | null;
    height: number | null;
    costPrice: number;
    effectiveCostPrice: number;
  };
}

export interface ProductDTO {
  id: number;
  sku: string;
  ean: string | null;
  name: string;
  brand: string | null;
  category: string | null;
  supplier: string | null;
  weight: number;
  width: number | null;
  length: number | null;
  height: number | null;
  costPrice: number;
  competitorPrice: number | null;
  minMarginPercent: number | null;
  effectiveCostPrice: number;
  costSource: ProductCostSource;
  isKit: boolean;
  kitItems: KitItemDTO[];
  usedInKitsCount?: number;
  activeNegotiationPrice: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SpecialNegotiationDTO {
  id: number;
  productId: number;
  product: {
    id: number;
    sku: string;
    ean?: string | null;
    name: string;
    costPrice?: number;
  };
  purchasePrice: number;
  supplier: string | null;
  notes: string | null;
  validFrom: string | null;
  validUntil: string | null;
  active: boolean;
  source: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformDTO {
  id: number;
  name: string;
  slug: string;
  color: string;
  logoDataUrl?: string | null;
  commissionRate: number;
  fixedFee: number;
  notes: string | null;
  active: boolean;
  shippingTableCount?: number;
  feeTableCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShippingCostRuleDTO {
  id: number;
  tableId: number;
  weightMinKg: number;
  weightMaxKg: number | null;
  priceMin: number;
  priceMax: number | null;
  cost: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShippingTableDTO {
  id: number;
  platformId: number;
  name: string;
  slug: string;
  description: string | null;
  reputationLevel: string | null;
  shippingType: string;
  capHalfPriceBelow: number | null;
  minCost: number | null;
  freeShippingMandatoryFrom: number | null;
  volumetricMode: VolumetricMode;
  volumetricDivisor: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  rules: ShippingCostRuleDTO[];
}

export interface FeeRuleDTO {
  id: number;
  tableId: number;
  priceMin: number;
  priceMax: number | null;
  commissionRate: number;
  fixedFee: number;
  createdAt: string;
  updatedAt: string;
}

export interface FeeTableDTO {
  id: number;
  platformId: number;
  name: string;
  slug: string;
  description: string | null;
  sellerType: FeeSellerType;
  extraPercentRate: number;
  extraPercentMaxCap: number | null;
  fixedFeeHalfPriceBelow: number | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  rules: FeeRuleDTO[];
}

interface RawNegotiationSelection {
  purchasePrice: unknown;
  active?: boolean;
  validFrom?: Date | null;
  validUntil?: Date | null;
}

function toNegotiationInputs(
  items?: RawNegotiationSelection[]
): NegotiationRuleInput[] {
  return (items ?? []).map((neg) => ({
    purchasePrice: Number(neg.purchasePrice),
    active: neg.active ?? true,
    validFrom: neg.validFrom ?? null,
    validUntil: neg.validUntil ?? null,
  }));
}

export function serializeProduct(
  product: Product & {
    specialNegotiations?: RawNegotiationSelection[];
    kitItems?: Array<{
      id: number;
      componentProductId: number;
      quantity: number;
      componentProduct: Product & {
        specialNegotiations?: RawNegotiationSelection[];
      };
    }>;
    _count?: { includedInKits?: number };
  }
): ProductDTO {
  const baseCostPrice = Number(product.costPrice);
  const directNegotiations = toNegotiationInputs(product.specialNegotiations);

  const kitItems = (product.kitItems ?? []).map((item) => {
    const compBaseCost = Number(item.componentProduct.costPrice);
    const compNegotiations = toNegotiationInputs(
      item.componentProduct.specialNegotiations
    );
    const compResolved = resolveProductCost({
      costPrice: compBaseCost,
      isKit: false,
      specialNegotiations: compNegotiations,
    });

    return {
      id: item.id,
      componentProductId: item.componentProductId,
      quantity: item.quantity,
      component: {
        id: item.componentProduct.id,
        sku: item.componentProduct.sku,
        ean: item.componentProduct.ean,
        name: item.componentProduct.name,
        weight: Number(item.componentProduct.weight),
        width:
          item.componentProduct.width !== null
            ? Number(item.componentProduct.width)
            : null,
        length:
          item.componentProduct.length !== null
            ? Number(item.componentProduct.length)
            : null,
        height:
          item.componentProduct.height !== null
            ? Number(item.componentProduct.height)
            : null,
        costPrice: compBaseCost,
        effectiveCostPrice: compResolved.effectiveCostPrice,
      },
      _compNegotiations: compNegotiations,
    };
  });

  const resolved = resolveProductCost({
    costPrice: baseCostPrice,
    isKit: product.isKit,
    specialNegotiations: directNegotiations,
    kitItems: kitItems.map((item) => ({
      quantity: item.quantity,
      componentCostPrice: item.component.costPrice,
      componentNegotiations: item._compNegotiations,
    })),
  });

  return {
    id: product.id,
    sku: product.sku,
    ean: product.ean,
    name: product.name,
    brand: product.brand ?? null,
    category: product.category ?? null,
    supplier: product.supplier ?? null,
    weight: Number(product.weight),
    width: product.width !== null ? Number(product.width) : null,
    length: product.length !== null ? Number(product.length) : null,
    height: product.height !== null ? Number(product.height) : null,
    costPrice: resolved.costPrice,
    competitorPrice:
      product.competitorPrice !== null && product.competitorPrice !== undefined
        ? Number(product.competitorPrice)
        : null,
    minMarginPercent:
      product.minMarginPercent !== null && product.minMarginPercent !== undefined
        ? Number(product.minMarginPercent)
        : null,
    effectiveCostPrice: resolved.effectiveCostPrice,
    costSource: resolved.costSource,
    isKit: product.isKit,
    kitItems: kitItems.map((item) => ({
      id: item.id,
      componentProductId: item.componentProductId,
      quantity: item.quantity,
      component: item.component,
    })),
    usedInKitsCount: product._count?.includedInKits,
    activeNegotiationPrice: resolved.activeNegotiationPrice,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export function serializeSpecialNegotiation(
  negotiation: SpecialNegotiation & {
    product: {
      id: number;
      sku: string;
      ean?: string | null;
      name: string;
      costPrice?: unknown;
    };
  }
): SpecialNegotiationDTO {
  return {
    id: negotiation.id,
    productId: negotiation.productId,
    product: {
      id: negotiation.product.id,
      sku: negotiation.product.sku,
      ean: negotiation.product.ean ?? null,
      name: negotiation.product.name,
      costPrice:
        negotiation.product.costPrice !== undefined
          ? Number(negotiation.product.costPrice)
          : undefined,
    },
    purchasePrice: Number(negotiation.purchasePrice),
    supplier: negotiation.supplier,
    notes: negotiation.notes,
    validFrom: negotiation.validFrom
      ? negotiation.validFrom.toISOString().slice(0, 10)
      : null,
    validUntil: negotiation.validUntil
      ? negotiation.validUntil.toISOString().slice(0, 10)
      : null,
    active: negotiation.active,
    source: negotiation.source,
    createdAt: negotiation.createdAt.toISOString(),
    updatedAt: negotiation.updatedAt.toISOString(),
  };
}

export function serializePlatform(
  platform: Platform & {
    _count?: { shippingTables?: number; feeTables?: number };
  }
): PlatformDTO {
  return {
    id: platform.id,
    name: platform.name,
    slug: platform.slug,
    color: platform.color,
    logoDataUrl: platform.logoDataUrl ?? null,
    commissionRate: Number(platform.commissionRate),
    fixedFee: Number(platform.fixedFee),
    notes: platform.notes,
    active: platform.active,
    shippingTableCount: platform._count?.shippingTables,
    feeTableCount: platform._count?.feeTables,
    createdAt: platform.createdAt.toISOString(),
    updatedAt: platform.updatedAt.toISOString(),
  };
}

export function serializeShippingRule(
  rule: ShippingCostRule
): ShippingCostRuleDTO {
  return {
    id: rule.id,
    tableId: rule.tableId,
    weightMinKg: Number(rule.weightMinKg),
    weightMaxKg: rule.weightMaxKg !== null ? Number(rule.weightMaxKg) : null,
    priceMin: Number(rule.priceMin),
    priceMax: rule.priceMax !== null ? Number(rule.priceMax) : null,
    cost: Number(rule.cost),
    createdAt: rule.createdAt.toISOString(),
    updatedAt: rule.updatedAt.toISOString(),
  };
}

export function serializeShippingTable(
  table: ShippingTable & { rules?: ShippingCostRule[] }
): ShippingTableDTO {
  return {
    id: table.id,
    platformId: table.platformId,
    name: table.name,
    slug: table.slug,
    description: table.description,
    reputationLevel: table.reputationLevel,
    shippingType: table.shippingType,
    capHalfPriceBelow:
      table.capHalfPriceBelow !== null ? Number(table.capHalfPriceBelow) : null,
    minCost: table.minCost !== null ? Number(table.minCost) : null,
    freeShippingMandatoryFrom:
      table.freeShippingMandatoryFrom !== null
        ? Number(table.freeShippingMandatoryFrom)
        : null,
    volumetricMode: normalizeVolumetricMode(table.volumetricMode),
    volumetricDivisor: table.volumetricDivisor ?? null,
    active: table.active,
    createdAt: table.createdAt.toISOString(),
    updatedAt: table.updatedAt.toISOString(),
    rules: (table.rules ?? []).map(serializeShippingRule),
  };
}

export function serializeFeeRule(rule: FeeRule): FeeRuleDTO {
  return {
    id: rule.id,
    tableId: rule.tableId,
    priceMin: Number(rule.priceMin),
    priceMax: rule.priceMax !== null ? Number(rule.priceMax) : null,
    commissionRate: Number(rule.commissionRate),
    fixedFee: Number(rule.fixedFee),
    createdAt: rule.createdAt.toISOString(),
    updatedAt: rule.updatedAt.toISOString(),
  };
}

export function serializeFeeTable(
  table: FeeTable & { rules?: FeeRule[] }
): FeeTableDTO {
  return {
    id: table.id,
    platformId: table.platformId,
    name: table.name,
    slug: table.slug,
    description: table.description,
    sellerType: normalizeFeeSellerType(table.sellerType),
    extraPercentRate: Number(table.extraPercentRate),
    extraPercentMaxCap:
      table.extraPercentMaxCap !== null
        ? Number(table.extraPercentMaxCap)
        : null,
    fixedFeeHalfPriceBelow:
      table.fixedFeeHalfPriceBelow !== null
        ? Number(table.fixedFeeHalfPriceBelow)
        : null,
    active: table.active,
    createdAt: table.createdAt.toISOString(),
    updatedAt: table.updatedAt.toISOString(),
    rules: (table.rules ?? []).map(serializeFeeRule),
  };
}

export interface ProductPlatformPriceDTO {
  id: number;
  productId: number;
  platformId: number;
  shippingTableId: number | null;
  feeTableId?: number | null;
  salePrice: number;
  customFreight: number | null;
  offerOptionalFreeShipping: boolean;
  updatedAt: string;
}

export function serializeProductPlatformPrice(
  price: ProductPlatformPrice
): ProductPlatformPriceDTO {
  return {
    id: price.id,
    productId: price.productId,
    platformId: price.platformId,
    shippingTableId: price.shippingTableId,
    feeTableId: price.feeTableId ?? null,
    salePrice: Number(price.salePrice),
    customFreight:
      price.customFreight !== null ? Number(price.customFreight) : null,
    offerOptionalFreeShipping: price.offerOptionalFreeShipping,
    updatedAt: price.updatedAt.toISOString(),
  };
}

export interface PricingOptionDTO {
  id: number;
  name: string;
  active: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export function serializePricingOption(
  option: (PricingTableType | PricingType) & {
    _count?: { pricingTables: number };
  }
): PricingOptionDTO {
  return {
    id: option.id,
    name: option.name,
    active: option.active,
    usageCount: option._count?.pricingTables ?? 0,
    createdAt: option.createdAt.toISOString(),
    updatedAt: option.updatedAt.toISOString(),
  };
}

export interface PricingTableItemDTO {
  id: number;
  productId: number;
  salePrice: number;
  snapshotCostPrice: number | null;
  customFreight: number | null;
  offerOptionalFreeShipping: boolean;
  otherAdditions: number | null;
  otherDiscounts: number | null;
}

export interface PricingTableDTO {
  id: number;
  name: string;
  description: string | null;
  platformId: number;
  platform: {
    id: number;
    name: string;
    slug: string;
    color: string;
  };
  shippingTableId: number | null;
  shippingTableName: string | null;
  feeTableId?: number | null;
  feeTableName?: string | null;
  tableTypeId: number | null;
  tableTypeName: string | null;
  pricingTypeId: number | null;
  pricingTypeName: string | null;
  commissionRate: number;
  fixedFee: number;
  taxRateOnCost: number;
  defaultFreight: number;
  pricingMode: PricingCalculationMode;
  targetMargin: number;
  enableOtherAdditions: boolean;
  otherAdditionsType: "fixed" | "percent";
  defaultOtherAdditions: number;
  enableOtherDiscounts: boolean;
  otherDiscountsType: "fixed" | "percent";
  defaultOtherDiscounts: number;
  createdByName: string | null;
  itemCount: number;
  items: PricingTableItemDTO[];
  createdAt: string;
  updatedAt: string;
}

export function serializePricingTableItem(
  item: PricingTableItem
): PricingTableItemDTO {
  return {
    id: item.id,
    productId: item.productId,
    salePrice: Number(item.salePrice),
    snapshotCostPrice:
      item.snapshotCostPrice !== null && item.snapshotCostPrice !== undefined
        ? Number(item.snapshotCostPrice)
        : null,
    customFreight:
      item.customFreight !== null ? Number(item.customFreight) : null,
    offerOptionalFreeShipping: item.offerOptionalFreeShipping,
    otherAdditions:
      item.otherAdditions !== null ? Number(item.otherAdditions) : null,
    otherDiscounts:
      item.otherDiscounts !== null ? Number(item.otherDiscounts) : null,
  };
}

export function serializePricingTable(
  table: PricingTable & {
    platform: Pick<Platform, "id" | "name" | "slug" | "color">;
    shippingTable?: Pick<ShippingTable, "id" | "name"> | null;
    feeTable?: Pick<FeeTable, "id" | "name"> | null;
    tableType?: Pick<PricingTableType, "id" | "name"> | null;
    pricingType?: Pick<PricingType, "id" | "name"> | null;
    createdBy?: Pick<User, "id" | "name"> | null;
    items?: PricingTableItem[];
    _count?: { items: number };
  }
): PricingTableDTO {
  const items = (table.items ?? []).map(serializePricingTableItem);
  return {
    id: table.id,
    name: table.name,
    description: table.description,
    platformId: table.platformId,
    platform: {
      id: table.platform.id,
      name: table.platform.name,
      slug: table.platform.slug,
      color: table.platform.color,
    },
    shippingTableId: table.shippingTableId,
    shippingTableName: table.shippingTable?.name ?? null,
    feeTableId: table.feeTableId ?? null,
    feeTableName: table.feeTable?.name ?? null,
    tableTypeId: table.tableTypeId,
    tableTypeName: table.tableType?.name ?? null,
    pricingTypeId: table.pricingTypeId,
    pricingTypeName: table.pricingType?.name ?? null,
    commissionRate: Number(table.commissionRate),
    fixedFee: Number(table.fixedFee),
    taxRateOnCost: Number(table.taxRateOnCost),
    defaultFreight: Number(table.defaultFreight),
    pricingMode: normalizePricingMode(table.pricingMode),
    targetMargin: Number(table.targetMargin),
    enableOtherAdditions: table.enableOtherAdditions,
    otherAdditionsType:
      table.otherAdditionsType === "percent" ? "percent" : "fixed",
    defaultOtherAdditions: Number(table.defaultOtherAdditions),
    enableOtherDiscounts: table.enableOtherDiscounts,
    otherDiscountsType:
      table.otherDiscountsType === "percent" ? "percent" : "fixed",
    defaultOtherDiscounts: Number(table.defaultOtherDiscounts),
    createdByName: table.createdBy?.name ?? null,
    itemCount: table._count?.items ?? items.length,
    items,
    createdAt: table.createdAt.toISOString(),
    updatedAt: table.updatedAt.toISOString(),
  };
}
