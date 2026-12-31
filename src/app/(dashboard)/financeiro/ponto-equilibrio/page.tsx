import { BreakEvenAbcClient } from "@/components/finance/BreakEvenAbcClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import {
  normalizeFixedCostCategory,
  salesEstimateKey,
  type MonthlyFixedCostDTO,
} from "@/lib/break-even-abc";
import { buildManagerReport } from "@/lib/manager-reports";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  serializeFeeTable,
  serializePlatform,
  serializePricingTable,
  serializeProduct,
  serializeProductPlatformPrice,
  serializeShippingTable,
  serializeSpecialNegotiation,
} from "@/lib/serializers";
import { getSystemParameters } from "@/lib/system-parameters";

export const dynamic = "force-dynamic";

export default async function PontoEquilibrioPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "finance:view")) {
    return (
      <AccessDenied
        title="Acesso restrito ao módulo Financeiro"
        description="Seu perfil não possui permissão para visualizar o Ponto de Equilíbrio e a Curva ABC de Lucro."
      />
    );
  }

  const canManageFixedCosts = hasPermission(user.permissions, "finance:manage");
  const canManageEstimates = hasAnyPermission(user.permissions, [
    "finance:estimates",
    "finance:manage",
  ]);
  const sysParams = await getSystemParameters();

  const [productsRaw, platformsRaw, savedPricesRaw, pricingTablesRaw, negotiationsRaw] =
    await Promise.all([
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
    ]);

  let initialFixedCosts: MonthlyFixedCostDTO[] = [];
  const initialSalesEstimates: Record<string, number> = {};
  let tablesReady = true;

  try {
    const [fixedRows, estimateRows] = await Promise.all([
      prisma.monthlyFixedCost.findMany({
        orderBy: [{ active: "desc" }, { amount: "desc" }, { name: "asc" }],
      }),
      prisma.productSalesEstimate.findMany({
        select: { productId: true, platformId: true, monthlyQuantity: true },
      }),
    ]);
    initialFixedCosts = fixedRows.map((row) => ({
      id: row.id,
      name: row.name,
      category: normalizeFixedCostCategory(row.category),
      amount: Number(row.amount),
      active: row.active,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
    for (const est of estimateRows) {
      initialSalesEstimates[salesEstimateKey(est.productId, est.platformId)] =
        est.monthlyQuantity;
    }
  } catch {
    tablesReady = false;
  }

  const products = productsRaw.map(serializeProduct);
  const platforms = platformsRaw.map((p) => ({
    ...serializePlatform(p),
    shippingTables: p.shippingTables.map(serializeShippingTable),
    feeTables: p.feeTables.map(serializeFeeTable),
  }));
  const report = buildManagerReport({
    products,
    platforms,
    savedPrices: savedPricesRaw.map(serializeProductPlatformPrice),
    pricingTables: pricingTablesRaw.map(serializePricingTable),
    negotiations: negotiationsRaw.map(serializeSpecialNegotiation),
    lowMarginThreshold: sysParams.lowMarginThreshold,
    expiringDaysWindow: sysParams.negotiationExpiryWarningDays,
    defaultTaxRateOnCost: sysParams.defaultTaxRateOnCost,
    taxBaseMode: sysParams.taxBaseMode,
    volumetricConfig: {
      useVolumetricWeight: sysParams.useVolumetricWeight,
      volumetricDivisor: sysParams.volumetricDivisor,
    },
    freeShippingOverrides: {
      mandatoryThreshold: sysParams.freeShippingMandatoryThreshold,
      minCost: sysParams.freeShippingMinCost,
    },
  });

  return (
    <BreakEvenAbcClient
      initialFixedCosts={initialFixedCosts}
      initialSalesEstimates={initialSalesEstimates}
      productRows={report.productRows}
      platforms={platforms.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
      }))}
      canManageFixedCosts={canManageFixedCosts}
      canManageEstimates={canManageEstimates}
      initialTablesReady={tablesReady}
    />
  );
}
