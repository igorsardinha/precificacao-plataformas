import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import {
  fetchMlSellerItems,
  getValidMlAccessToken,
  ML_PROVIDER_KEY,
} from "@/lib/mercadolivre-api";
import { matchListingToProduct } from "@/lib/mercadolivre-utils";
import { prisma } from "@/lib/prisma";
import { getSystemParameters } from "@/lib/system-parameters";

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("integrations:manage");
    if (auth.response) return auth.response;

    const sysParams = await getSystemParameters();
    if (!sysParams.enableMarketplaceIntegrations) {
      return NextResponse.json(
        {
          error:
            "As Integrações de Marketplace estão desativadas nos Parâmetros do Sistema.",
        },
        { status: 400 }
      );
    }

    const connection = await prisma.marketplaceConnection.findUnique({
      where: { provider: ML_PROVIDER_KEY },
    });

    if (!connection || !connection.active) {
      return NextResponse.json(
        { error: "Nenhuma conta do Mercado Livre conectada." },
        { status: 400 }
      );
    }

    const accessToken = await getValidMlAccessToken(connection);
    const [mlItems, products] = await Promise.all([
      fetchMlSellerItems(accessToken, connection.sellerId),
      prisma.product.findMany({
        select: { id: true, sku: true, ean: true },
      }),
    ]);

    const existingListings = await prisma.productMarketplaceListing.findMany({
      where: { connectionId: connection.id },
      select: {
        id: true,
        externalItemId: true,
        variationId: true,
        productId: true,
      },
    });
    const existingProductLink = new Map(
      existingListings.map((l) => [
        `${l.externalItemId}:${l.variationId}`,
        l.productId,
      ])
    );

    const now = new Date();
    let linkedCount = 0;

    await prisma.$transaction(
      async (tx) => {
        for (const item of mlItems) {
          const existingLink =
            existingProductLink.get(
              `${item.externalItemId}:${item.variationId}`
            ) ?? null;
          const autoProductId =
            existingLink ?? matchListingToProduct(item, products);
          if (autoProductId !== null) linkedCount += 1;

          await tx.productMarketplaceListing.upsert({
            where: {
              connectionId_externalItemId_variationId: {
                connectionId: connection.id,
                externalItemId: item.externalItemId,
                variationId: item.variationId,
              },
            },
            update: {
              productId: autoProductId,
              title: item.title,
              sellerSku: item.sellerSku,
              gtin: item.gtin,
              listingTypeId: item.listingTypeId,
              categoryId: item.categoryId,
              status: item.status,
              channelPrice: item.channelPrice,
              availableQuantity: item.availableQuantity,
              permalink: item.permalink,
              lastSyncedAt: now,
            },
            create: {
              connectionId: connection.id,
              productId: autoProductId,
              externalItemId: item.externalItemId,
              variationId: item.variationId,
              title: item.title,
              sellerSku: item.sellerSku,
              gtin: item.gtin,
              listingTypeId: item.listingTypeId,
              categoryId: item.categoryId,
              status: item.status,
              channelPrice: item.channelPrice,
              availableQuantity: item.availableQuantity,
              permalink: item.permalink,
              lastSyncedAt: now,
            },
          });
        }

        await tx.marketplaceConnection.update({
          where: { id: connection.id },
          data: { lastSyncedAt: now },
        });
      },
      { timeout: 30000 }
    );

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "IMPORT",
      entity: "integration",
      entityId: connection.id,
      summary: `Sincronizou ${mlItems.length} anúncio(s) do Mercado Livre (${linkedCount} vinculado(s) por SKU/EAN).`,
      details: { total: mlItems.length, linkedCount },
      request,
    });

    const listings = await prisma.productMarketplaceListing.findMany({
      where: { connectionId: connection.id },
      orderBy: [{ status: "asc" }, { title: "asc" }],
    });

    return NextResponse.json({
      syncedCount: mlItems.length,
      linkedCount,
      lastSyncedAt: now.toISOString(),
      listings: listings.map((l) => ({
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
      })),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível sincronizar os anúncios do Mercado Livre."
    );
  }
}
