import { PricingCalculatorClient } from "@/components/pricing/PricingCalculatorClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  serializeFeeTable,
  serializePlatform,
  serializePricingOption,
  serializePricingTable,
  serializeProduct,
  serializeProductPlatformPrice,
  serializeShippingTable,
} from "@/lib/serializers";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function CalculadoraPage({
  searchParams,
}: {
  searchParams: Promise<{ tabela?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  const canView =
    hasPermission(user.permissions, "calculator:view") &&
    hasPermission(user.permissions, "products:view") &&
    hasPermission(user.permissions, "platforms:view");

  if (!canView) {
    return (
      <AccessDenied
        title="Acesso restrito à Calculadora"
        description="Seu perfil precisa ter permissão de Calculadora, Produtos e Plataformas para utilizar a calculadora de precificação."
      />
    );
  }

  const { tabela } = await searchParams;
  const parsedTableId = Number(tabela);
  const requestedTableId =
    tabela && Number.isInteger(parsedTableId) && parsedTableId > 0
      ? parsedTableId
      : null;

  const [
    products,
    platforms,
    savedPrices,
    pricingTables,
    tableTypes,
    pricingTypes,
    loadedTable,
    systemParameters,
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
        _count: {
          select: { includedInKits: true },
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
    prisma.productPlatformPrice.findMany({
      orderBy: { productId: "asc" },
    }),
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
        _count: {
          select: { items: true },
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
    requestedTableId
      ? prisma.pricingTable.findUnique({
          where: { id: requestedTableId },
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
        })
      : Promise.resolve(null),
    getSystemParameters(),
  ]);

  return (
    <PricingCalculatorClient
      products={products.map(serializeProduct)}
      platforms={platforms.map((platform) => ({
        ...serializePlatform(platform),
        shippingTables: platform.shippingTables.map(serializeShippingTable),
        feeTables: platform.feeTables.map(serializeFeeTable),
      }))}
      initialSavedPrices={savedPrices.map(serializeProductPlatformPrice)}
      initialPricingTables={pricingTables.map(serializePricingTable)}
      initialTableTypes={tableTypes.map(serializePricingOption)}
      initialPricingTypes={pricingTypes.map(serializePricingOption)}
      initialLoadedTable={loadedTable ? serializePricingTable(loadedTable) : null}
      systemParameters={systemParameters}
      canSave={hasAnyPermission(user.permissions, [
        "calculator:edit",
        "pricing_tables:create",
        "pricing_tables:edit",
      ])}
      canExport={hasPermission(user.permissions, "calculator:export")}
      canViewFees={hasPermission(user.permissions, "fees:view")}
      canSimulateAds={hasPermission(user.permissions, "calculator:simulate_ads")}
    />
  );
}
