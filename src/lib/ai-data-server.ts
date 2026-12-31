import { buildDeterministicDiagnostics } from "./ai-diagnostics";
import { loadInventorySnapshot } from "./inventory-server";
import { buildManagerReport } from "./manager-reports";
import { findPriceCliffOpportunities } from "./price-cliff-optimizer";
import { prisma } from "./prisma";
import {
  serializeFeeTable,
  serializePlatform,
  serializePricingTable,
  serializeProduct,
  serializeProductPlatformPrice,
  serializeShippingTable,
  serializeSpecialNegotiation,
} from "./serializers";
import { getSystemParameters } from "./system-parameters";

export async function loadAiOperationalContext() {
  const sysParams = await getSystemParameters();

  const [
    productsRaw,
    platformsRaw,
    savedPricesRaw,
    pricingTablesRaw,
    negotiationsRaw,
    inventorySnapshot,
  ] = await Promise.all([
    prisma.product.findMany({
      orderBy: { id: "asc" },
      include: {
        specialNegotiations: {
          where: { active: true },
          orderBy: { updatedAt: "desc" },
          select: {
            purchasePrice: true,
            active: true,
            validFrom: true,
            validUntil: true,
          },
        },
        kitItems: {
          orderBy: { id: "asc" },
          include: {
            componentProduct: {
              include: {
                specialNegotiations: {
                  where: { active: true },
                  orderBy: { updatedAt: "desc" },
                  select: {
                    purchasePrice: true,
                    active: true,
                    validFrom: true,
                    validUntil: true,
                  },
                },
              },
            },
          },
        },
        _count: { select: { includedInKits: true } },
      },
    }),
    prisma.platform.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: {
        shippingTables: {
          where: { active: true },
          orderBy: { id: "asc" },
          include: {
            rules: { orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }] },
          },
        },
        feeTables: {
          where: { active: true },
          orderBy: { id: "asc" },
          include: {
            rules: { orderBy: { priceMin: "asc" } },
          },
        },
      },
    }),
    prisma.productPlatformPrice.findMany({
      orderBy: { productId: "asc" },
    }),
    prisma.pricingTable.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        platform: { select: { id: true, name: true, slug: true, color: true } },
        shippingTable: { select: { id: true, name: true } },
        feeTable: { select: { id: true, name: true } },
        tableType: { select: { id: true, name: true } },
        pricingType: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
        items: { orderBy: { productId: "asc" } },
        _count: { select: { items: true } },
      },
    }),
    prisma.specialNegotiation.findMany({
      orderBy: [{ active: "desc" }, { updatedAt: "desc" }],
      include: {
        product: {
          select: { id: true, sku: true, ean: true, name: true, costPrice: true },
        },
      },
    }),
    sysParams.enableInventoryManagement
      ? loadInventorySnapshot()
      : Promise.resolve(null),
  ]);

  const products = productsRaw.map(serializeProduct);
  const platforms = platformsRaw.map((p) => ({
    ...serializePlatform(p),
    shippingTables: p.shippingTables.map(serializeShippingTable),
    feeTables: p.feeTables.map(serializeFeeTable),
  }));
  const savedPrices = savedPricesRaw.map(serializeProductPlatformPrice);
  const pricingTables = pricingTablesRaw.map(serializePricingTable);
  const negotiations = negotiationsRaw.map(serializeSpecialNegotiation);

  const volumetricConfig = {
    useVolumetricWeight: sysParams.useVolumetricWeight,
    volumetricDivisor: sysParams.volumetricDivisor,
  };
  const freeShippingOverrides = {
    mandatoryThreshold: sysParams.freeShippingMandatoryThreshold,
    minCost: sysParams.freeShippingMinCost,
  };

  const report = buildManagerReport({
    products,
    platforms,
    savedPrices,
    pricingTables,
    negotiations,
    lowMarginThreshold: sysParams.lowMarginThreshold,
    expiringDaysWindow: sysParams.negotiationExpiryWarningDays,
    defaultTaxRateOnCost: sysParams.defaultTaxRateOnCost,
    taxBaseMode: sysParams.taxBaseMode,
    volumetricConfig,
    freeShippingOverrides,
  });

  const priceCliffOpportunities = findPriceCliffOpportunities({
    products,
    platforms,
    savedPrices,
    pricingTables,
    defaultTaxRateOnCost: sysParams.defaultTaxRateOnCost,
    taxBaseMode: sysParams.taxBaseMode,
    volumetricConfig,
    freeShippingOverrides,
  });

  const stockSummaries = inventorySnapshot?.summaries ?? [];
  const diagnostics = buildDeterministicDiagnostics({
    report,
    stockSummaries,
    priceCliffOpportunities,
    enableInventoryManagement: sysParams.enableInventoryManagement,
  });

  return {
    sysParams,
    products,
    platforms,
    savedPrices,
    pricingTables,
    negotiations,
    stockSummaries,
    priceCliffOpportunities,
    report,
    diagnostics,
  };
}
