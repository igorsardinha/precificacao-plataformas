import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { getMlConfig, ML_PROVIDER_KEY } from "@/lib/mercadolivre-api";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("integrations:view");
    if (auth.response) return auth.response;

    const origin = new URL(request.url).origin;
    const config = getMlConfig(origin);
    const connection = await prisma.marketplaceConnection.findUnique({
      where: { provider: ML_PROVIDER_KEY },
      select: {
        id: true,
        sellerId: true,
        sellerNickname: true,
        siteId: true,
        active: true,
        lastSyncedAt: true,
        tokenExpiresAt: true,
        platformId: true,
        _count: { select: { listings: true } },
      },
    });

    return NextResponse.json({
      configured: config.configured,
      redirectUri: config.redirectUri,
      connection: connection
        ? {
            id: connection.id,
            sellerId: connection.sellerId,
            sellerNickname: connection.sellerNickname,
            siteId: connection.siteId,
            active: connection.active,
            platformId: connection.platformId,
            listingsCount: connection._count.listings,
            lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
            tokenExpiresAt: connection.tokenExpiresAt.toISOString(),
          }
        : null,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível consultar o status da integração Mercado Livre."
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireApiPermission("integrations:manage");
    if (auth.response) return auth.response;

    const existing = await prisma.marketplaceConnection.findUnique({
      where: { provider: ML_PROVIDER_KEY },
      select: { id: true, sellerNickname: true },
    });

    if (!existing) {
      return NextResponse.json({ ok: true });
    }

    await prisma.marketplaceConnection.delete({
      where: { id: existing.id },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "integration",
      entityId: existing.id,
      summary: `Desconectou conta Mercado Livre "${existing.sellerNickname ?? existing.id}".`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível desconectar a conta do Mercado Livre."
    );
  }
}
