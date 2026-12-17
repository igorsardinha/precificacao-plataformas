import { Link2, SlidersHorizontal } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { MercadoLivreClient } from "@/components/integrations/MercadoLivreClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { loadInventorySnapshot } from "@/lib/inventory-server";
import { getMlConfig, ML_PROVIDER_KEY } from "@/lib/mercadolivre-api";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function MercadoLivreIntegrationPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "integrations:view")) {
    return (
      <AccessDenied
        title="Acesso restrito a Integrações"
        description="Seu perfil não possui permissão para visualizar a integração com o Mercado Livre."
      />
    );
  }

  const headersList = await headers();
  const host = headersList.get("x-forwarded-host") || headersList.get("host");
  const proto = headersList.get("x-forwarded-proto") || "https";
  const inferredOrigin = host ? `${proto}://${host}` : undefined;
  const config = getMlConfig(inferredOrigin);

  const sysParams = await getSystemParameters();
  if (!sysParams.enableMarketplaceIntegrations) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Link2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Integrações com Marketplaces desativadas
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
          O parâmetro global &ldquo;Ativar Integração Mercado Livre /
          Marketplaces&rdquo; está desativado nas configurações do sistema.
        </p>
        {hasPermission(user.permissions, "parameters:view") ? (
          <Link
            href="/parametros"
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Ativar em Parâmetros</span>
          </Link>
        ) : null}
      </div>
    );
  }

  const paramsQuery = await searchParams;

  const [connection, mlPlatform, productsRaw, inventorySnapshot] =
    await Promise.all([
      prisma.marketplaceConnection.findUnique({
        where: { provider: ML_PROVIDER_KEY },
        include: {
          listings: {
            orderBy: [{ status: "asc" }, { title: "asc" }],
          },
        },
      }),
      prisma.platform.findFirst({
        where: {
          OR: [
            { slug: "mercado-livre" },
            { name: { contains: "Mercado Livre", mode: "insensitive" } },
          ],
        },
        select: { id: true, name: true },
      }),
      prisma.product.findMany({
        orderBy: { sku: "asc" },
        select: { id: true, sku: true, ean: true, name: true },
      }),
      sysParams.enableInventoryManagement
        ? loadInventorySnapshot()
        : Promise.resolve(null),
    ]);

  const targetPlatformId = connection?.platformId ?? mlPlatform?.id ?? null;
  const savedPricesRaw = targetPlatformId
    ? await prisma.productPlatformPrice.findMany({
        where: { platformId: targetPlatformId },
        select: { productId: true, salePrice: true },
      })
    : [];

  const priceByProductId: Record<number, number> = {};
  for (const row of savedPricesRaw) {
    priceByProductId[row.productId] = Number(row.salePrice);
  }

  const channelStockByProductId: Record<number, number> = {};
  if (inventorySnapshot) {
    for (const sum of inventorySnapshot.summaries) {
      channelStockByProductId[sum.productId] = sum.channelAvailable;
    }
  }

  return (
    <MercadoLivreClient
      configured={config.configured}
      redirectUri={config.redirectUri}
      webhookUrl={`${(inferredOrigin ?? "https://seu-dominio.vercel.app").replace(/\/$/, "")}/api/webhooks/mercadolivre`}
      enableInventoryManagement={sysParams.enableInventoryManagement}
      defaultIncludeStock={
        sysParams.enableInventoryManagement && sysParams.mlAutoSyncStock
      }
      canManage={hasPermission(user.permissions, "integrations:manage")}
      canPublish={hasPermission(user.permissions, "integrations:publish")}
      initialBanner={
        paramsQuery.connected === "1"
          ? {
              type: "success",
              text: "Conta do Mercado Livre conectada com sucesso! Clique em Sincronizar Anúncios para importar seus itens.",
            }
          : paramsQuery.error
            ? {
                type: "error",
                text: `Não foi possível concluir a conexão OAuth (${paramsQuery.error}). Verifique ML_CLIENT_ID, ML_CLIENT_SECRET e a Redirect URI.`,
              }
            : null
      }
      initialConnection={
        connection
          ? {
              id: connection.id,
              sellerId: connection.sellerId,
              sellerNickname: connection.sellerNickname,
              siteId: connection.siteId,
              active: connection.active,
              lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
            }
          : null
      }
      initialListings={
        connection
          ? connection.listings.map((l) => ({
              id: l.id,
              productId: l.productId,
              externalItemId: l.externalItemId,
              variationId: l.variationId,
              title: l.title,
              sellerSku: l.sellerSku,
              gtin: l.gtin,
              listingTypeId: l.listingTypeId,
              status: l.status,
              channelPrice: Number(l.channelPrice),
              availableQuantity: l.availableQuantity,
              permalink: l.permalink,
              lastSyncedAt: l.lastSyncedAt.toISOString(),
            }))
          : []
      }
      products={productsRaw}
      priceByProductId={priceByProductId}
      channelStockByProductId={channelStockByProductId}
    />
  );
}
