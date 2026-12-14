import { ManagerReportsClient } from "@/components/reports/ManagerReportsClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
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

type ReportTabParam =
  | "plataformas"
  | "produtos"
  | "tabelas"
  | "condicoes"
  | "alertas";

const VALID_TABS = new Set<ReportTabParam>([
  "plataformas",
  "produtos",
  "tabelas",
  "condicoes",
  "alertas",
]);

export default async function RelatoriosPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; status?: string; tabela?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  const canView =
    hasPermission(user.permissions, "reports:view") &&
    hasPermission(user.permissions, "products:view") &&
    hasPermission(user.permissions, "platforms:view");

  if (!canView) {
    return (
      <AccessDenied
        title="Acesso restrito a Relatórios do Gestor"
        description="Seu perfil precisa ter permissões de Relatórios, Produtos e Plataformas para acessar os relatórios gerenciais."
      />
    );
  }

  const { tab, status, tabela } = await searchParams;

  const initialTab: ReportTabParam =
    tab && VALID_TABS.has(tab as ReportTabParam)
      ? (tab as ReportTabParam)
      : "plataformas";

  const initialStatusFilter =
    status === "negative" || status === "low" || status === "healthy"
      ? status
      : "all";

  const parsedTableId = Number(tabela);
  const initialPricingTableId =
    tabela && Number.isInteger(parsedTableId) && parsedTableId > 0
      ? parsedTableId
      : null;

  const [
    productsRaw,
    platformsRaw,
    savedPricesRaw,
    pricingTablesRaw,
    negotiationsRaw,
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
        items: {
          orderBy: { productId: "asc" },
        },
        _count: {
          select: { items: true },
        },
      },
    }),
    prisma.specialNegotiation.findMany({
      orderBy: [{ active: "desc" }, { updatedAt: "desc" }],
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            ean: true,
            name: true,
            costPrice: true,
          },
        },
      },
    }),
    getSystemParameters(),
  ]);

  return (
    <ManagerReportsClient
      products={productsRaw.map(serializeProduct)}
      platforms={platformsRaw.map((platform) => ({
        ...serializePlatform(platform),
        shippingTables: platform.shippingTables.map(serializeShippingTable),
        feeTables: platform.feeTables.map(serializeFeeTable),
      }))}
      savedPrices={savedPricesRaw.map(serializeProductPlatformPrice)}
      pricingTables={pricingTablesRaw.map(serializePricingTable)}
      negotiations={negotiationsRaw.map(serializeSpecialNegotiation)}
      systemParameters={systemParameters}
      initialTab={initialTab}
      initialStatusFilter={initialStatusFilter}
      initialPricingTableId={initialPricingTableId}
      canExport={hasPermission(user.permissions, "reports:export")}
      referenceNowIso={new Date().toISOString()}
    />
  );
}
