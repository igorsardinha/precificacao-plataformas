import { PriceHistoryClient } from "@/components/pricing/PriceHistoryClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { serializePriceCostHistory } from "@/lib/price-history-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function HistoricoPrecosPage({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "history:view")) {
    return (
      <AccessDenied
        title="Acesso restrito ao Histórico"
        description="Seu perfil não possui permissão para visualizar o histórico de custos e preços."
      />
    );
  }

  const { productId } = await searchParams;
  const parsedProductId = Number(productId);
  const initialProductId =
    productId && Number.isInteger(parsedProductId) && parsedProductId > 0
      ? parsedProductId
      : null;

  const [products, platforms] = await Promise.all([
    prisma.product.findMany({
      orderBy: { sku: "asc" },
      select: { id: true, sku: true, name: true },
    }),
    prisma.platform.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: { id: true, name: true, color: true },
    }),
  ]);

  let initialEntries = [] as ReturnType<typeof serializePriceCostHistory>[];
  let tableReady = true;

  try {
    const since = new Date(Date.now() - 90 * 86_400_000);
    const rows = await prisma.priceCostHistory.findMany({
      where: {
        createdAt: { gte: since },
        ...(initialProductId ? { productId: initialProductId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        product: { select: { sku: true, name: true } },
        platform: { select: { name: true, color: true } },
      },
    });
    initialEntries = rows.map(serializePriceCostHistory);
  } catch {
    tableReady = false;
  }

  return (
    <PriceHistoryClient
      initialEntries={initialEntries}
      products={products}
      platforms={platforms}
      initialProductId={initialProductId}
      initialTableReady={tableReady}
    />
  );
}
