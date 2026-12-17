import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { loadInventorySnapshot } from "@/lib/inventory-server";
import {
  getValidMlAccessToken,
  ML_PROVIDER_KEY,
  updateMlItemPriceAndStock,
} from "@/lib/mercadolivre-api";
import { prisma } from "@/lib/prisma";
import { getSystemParameters } from "@/lib/system-parameters";
import { mlPublishSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("integrations:publish");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = mlPublishSchema.parse(body);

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

    const shouldIncludeStock =
      data.includeStock && sysParams.enableInventoryManagement;

    const mlPlatform =
      connection.platformId !== null
        ? { id: connection.platformId }
        : await prisma.platform.findFirst({
            where: { slug: "mercado-livre" },
            select: { id: true },
          });

    const [listings, savedPrices, stockSnapshot] = await Promise.all([
      prisma.productMarketplaceListing.findMany({
        where: {
          connectionId: connection.id,
          id: { in: data.listingIds },
        },
      }),
      mlPlatform
        ? prisma.productPlatformPrice.findMany({
            where: { platformId: mlPlatform.id },
          })
        : Promise.resolve([]),
      shouldIncludeStock ? loadInventorySnapshot() : Promise.resolve(null),
    ]);

    const priceByProductId = new Map(
      savedPrices.map((p) => [p.productId, Number(p.salePrice)])
    );
    const stockByProductId = new Map(
      (stockSnapshot?.summaries ?? []).map((s) => [
        s.productId,
        s.channelAvailable,
      ])
    );

    const accessToken = await getValidMlAccessToken(connection);

    const succeeded: Array<{ id: number; externalItemId: string }> = [];
    const failed: Array<{ id: number; externalItemId: string; reason: string }> =
      [];

    for (const listing of listings) {
      if (!listing.productId) {
        failed.push({
          id: listing.id,
          externalItemId: listing.externalItemId,
          reason: "Anúncio ainda não vinculado a um SKU interno.",
        });
        continue;
      }

      const targetPrice = data.includePrice
        ? priceByProductId.get(listing.productId)
        : undefined;
      const targetStock = shouldIncludeStock
        ? stockByProductId.get(listing.productId)
        : undefined;

      if (data.includePrice && (!targetPrice || targetPrice <= 0)) {
        failed.push({
          id: listing.id,
          externalItemId: listing.externalItemId,
          reason: "SKU sem preço salvo para Mercado Livre no PrecificaHub.",
        });
        continue;
      }

      if (
        targetPrice !== undefined &&
        sysParams.mlMaxPriceDropPercent > 0 &&
        Number(listing.channelPrice) > 0
      ) {
        const currentChannelPrice = Number(listing.channelPrice);
        const dropPercent =
          ((currentChannelPrice - targetPrice) / currentChannelPrice) * 100;
        if (dropPercent > sysParams.mlMaxPriceDropPercent) {
          failed.push({
            id: listing.id,
            externalItemId: listing.externalItemId,
            reason: `Queda de preço de ${dropPercent.toFixed(1)}% excede a trava máxima de ${sysParams.mlMaxPriceDropPercent}% configurada em Parâmetros.`,
          });
          continue;
        }
      }

      try {
        await updateMlItemPriceAndStock(accessToken, {
          externalItemId: listing.externalItemId,
          variationId: listing.variationId,
          price: targetPrice,
          availableQuantity: targetStock,
        });

        await prisma.productMarketplaceListing.update({
          where: { id: listing.id },
          data: {
            ...(targetPrice !== undefined ? { channelPrice: targetPrice } : {}),
            ...(targetStock !== undefined
              ? { availableQuantity: targetStock }
              : {}),
            lastSyncedAt: new Date(),
          },
        });

        succeeded.push({
          id: listing.id,
          externalItemId: listing.externalItemId,
        });
      } catch (err) {
        failed.push({
          id: listing.id,
          externalItemId: listing.externalItemId,
          reason:
            err instanceof Error
              ? err.message
              : "Erro ao atualizar anúncio no ML.",
        });
      }
    }

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "integration",
      entityId: connection.id,
      summary: `Publicou ${succeeded.length} anúncio(s) no Mercado Livre (${failed.length} falha(s)).`,
      details: {
        succeededCount: succeeded.length,
        failedCount: failed.length,
        includePrice: data.includePrice,
        includeStock: shouldIncludeStock,
      },
      request,
    });

    return NextResponse.json({
      succeeded,
      failed,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível publicar as alterações no Mercado Livre."
    );
  }
}
