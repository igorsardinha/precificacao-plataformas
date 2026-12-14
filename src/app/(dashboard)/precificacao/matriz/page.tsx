import { ComparisonMatrixClient } from "@/components/pricing/ComparisonMatrixClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { PRODUCT_FULL_INCLUDE } from "@/lib/product-queries";
import {
  serializeFeeTable,
  serializePlatform,
  serializeProduct,
  serializeProductPlatformPrice,
  serializeShippingTable,
} from "@/lib/serializers";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function MatrizComparativaPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const canView =
    hasPermission(user.permissions, "calculator:view") &&
    hasPermission(user.permissions, "products:view") &&
    hasPermission(user.permissions, "platforms:view");

  if (!canView) {
    return (
      <AccessDenied
        title="Acesso restrito à Matriz Comparativa"
        description="Seu perfil precisa ter permissões de Calculadora, Produtos e Plataformas para visualizar a matriz SKU × Plataformas."
      />
    );
  }

  const [productsRaw, platformsRaw, savedPricesRaw, systemParameters] =
    await Promise.all([
    prisma.product.findMany({
      orderBy: { id: "asc" },
      include: PRODUCT_FULL_INCLUDE,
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
    getSystemParameters(),
  ]);

  return (
    <ComparisonMatrixClient
      products={productsRaw.map(serializeProduct)}
      platforms={platformsRaw.map((p) => ({
        ...serializePlatform(p),
        shippingTables: p.shippingTables.map(serializeShippingTable),
        feeTables: p.feeTables.map(serializeFeeTable),
      }))}
      savedPrices={savedPricesRaw.map(serializeProductPlatformPrice)}
      systemParameters={systemParameters}
      canExport={
        hasPermission(user.permissions, "calculator:export") ||
        hasPermission(user.permissions, "reports:export")
      }
    />
  );
}
