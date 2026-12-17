import { PricingTablesListClient } from "@/components/pricing/PricingTablesListClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import type { PlatformWithShippingDTO } from "@/lib/manager-reports";
import { hasPermission } from "@/lib/permissions";
import {
  evaluatePricingTableStaleness,
  type PricingTableStalenessDTO,
} from "@/lib/pricing-table-health";
import { prisma } from "@/lib/prisma";
import { loadSerializedProductsMap } from "@/lib/product-queries";
import {
  serializeFeeTable,
  serializePlatform,
  serializePricingOption,
  serializePricingTable,
  serializeShippingTable,
} from "@/lib/serializers";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function PricingTablesListPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  const canView =
    hasPermission(user.permissions, "pricing_tables:view") &&
    hasPermission(user.permissions, "products:view") &&
    hasPermission(user.permissions, "platforms:view");

  if (!canView) {
    return (
      <AccessDenied
        title="Acesso restrito a Tabelas Criadas"
        description="Seu perfil precisa ter permissão de Tabelas de Precificação, Produtos e Plataformas para visualizar as tabelas criadas."
      />
    );
  }

  const { status } = await searchParams;
  const initialStalenessFilter =
    status === "stale" || status === "fresh" ? status : "all";

  const [
    pricingTablesRaw,
    platformsRaw,
    tableTypes,
    pricingTypes,
    productsMap,
    systemParameters,
  ] = await Promise.all([
      prisma.pricingTable.findMany({
        orderBy: { updatedAt: "desc" },
        include: {
          platform: {
            select: { id: true, name: true, slug: true, color: true },
          },
          shippingTable: {
            select: { id: true, name: true },
          },
          feeTable: {
            select: { id: true, name: true },
          },
          tableType: {
            select: { id: true, name: true },
          },
          pricingType: {
            select: { id: true, name: true },
          },
          createdBy: {
            select: { id: true, name: true },
          },
          items: {
            orderBy: { productId: "asc" },
          },
          _count: {
            select: { items: true },
          },
        },
      }),
      prisma.platform.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
        include: {
          shippingTables: {
            where: { active: true },
            orderBy: { id: "asc" },
            include: {
              rules: {
                orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }],
              },
            },
          },
          feeTables: {
            where: { active: true },
            orderBy: { id: "asc" },
            include: {
              rules: {
                orderBy: { priceMin: "asc" },
              },
            },
          },
        },
      }),
      prisma.pricingTableType.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
        include: { _count: { select: { pricingTables: true } } },
      }),
      prisma.pricingType.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
        include: { _count: { select: { pricingTables: true } } },
      }),
      loadSerializedProductsMap(),
      getSystemParameters(),
    ]);

  const platformsWithShippingMap = new Map<number, PlatformWithShippingDTO>();
  for (const p of platformsRaw) {
    platformsWithShippingMap.set(p.id, {
      ...serializePlatform(p),
      shippingTables: p.shippingTables.map(serializeShippingTable),
      feeTables: p.feeTables.map(serializeFeeTable),
    });
  }

  const serializedTables = pricingTablesRaw.map(serializePricingTable);
  const volumetricConfig = {
    useVolumetricWeight: systemParameters.useVolumetricWeight,
    volumetricDivisor: systemParameters.volumetricDivisor,
  };
  const freeShippingOverrides = {
    mandatoryThreshold: systemParameters.freeShippingMandatoryThreshold,
    minCost: systemParameters.freeShippingMinCost,
  };
  const stalenessByTableId: Record<number, PricingTableStalenessDTO> = {};
  for (const table of serializedTables) {
    stalenessByTableId[table.id] = evaluatePricingTableStaleness(
      table,
      productsMap,
      platformsWithShippingMap,
      volumetricConfig,
      systemParameters.taxBaseMode,
      freeShippingOverrides
    );
  }

  return (
    <PricingTablesListClient
      initialTables={serializedTables}
      initialStalenessByTableId={stalenessByTableId}
      initialStalenessFilter={initialStalenessFilter}
      platforms={platformsRaw.map(serializePlatform)}
      tableTypes={tableTypes.map(serializePricingOption)}
      pricingTypes={pricingTypes.map(serializePricingOption)}
      canEdit={hasPermission(user.permissions, "pricing_tables:edit")}
      canDelete={hasPermission(user.permissions, "pricing_tables:delete")}
    />
  );
}
