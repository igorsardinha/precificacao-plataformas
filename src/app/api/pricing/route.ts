import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { syncProductPlatformPricesBatch } from "@/lib/db-batch";
import { recordPriceCostHistoryEntries } from "@/lib/price-history-server";
import { prisma } from "@/lib/prisma";
import { serializeProductPlatformPrice } from "@/lib/serializers";
import { pricingSaveBatchSchema } from "@/lib/validators";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("calculator:view");
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const platformIdParam = searchParams.get("platformId");

    const where =
      platformIdParam && Number.isInteger(Number(platformIdParam))
        ? { platformId: Number(platformIdParam) }
        : {};

    const prices = await prisma.productPlatformPrice.findMany({
      where,
      orderBy: { productId: "asc" },
    });

    return NextResponse.json({
      prices: prices.map(serializeProductPlatformPrice),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar os preços salvos."
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("calculator:edit");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = pricingSaveBatchSchema.parse(body);

    const shippingTableId = data.shippingTableId ?? null;
    const feeTableId = data.feeTableId ?? null;
    const [platform, table, feeTable] = await Promise.all([
      prisma.platform.findUnique({
        where: { id: data.platformId },
        select: { id: true },
      }),
      shippingTableId !== null
        ? prisma.shippingTable.findUnique({
            where: { id: shippingTableId },
            select: { id: true },
          })
        : Promise.resolve(null),
      feeTableId !== null
        ? prisma.feeTable.findFirst({
            where: { id: feeTableId, platformId: data.platformId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);

    if (!platform) {
      return NextResponse.json(
        { error: "Plataforma não encontrada." },
        { status: 404 }
      );
    }

    if (shippingTableId !== null && !table) {
      return NextResponse.json(
        { error: "Tabela de frete selecionada não encontrada." },
        { status: 400 }
      );
    }

    if (feeTableId !== null && !feeTable) {
      return NextResponse.json(
        { error: "Tabela de taxas variáveis selecionada não pertence à plataforma." },
        { status: 400 }
      );
    }

    const previousPriceRows = await prisma.productPlatformPrice.findMany({
      where: {
        platformId: data.platformId,
        productId: { in: data.items.map((item) => item.productId) },
      },
      select: { productId: true, salePrice: true },
    });
    const prevPriceByProductId = new Map<number, number>(
      previousPriceRows.map((row) => [row.productId, Number(row.salePrice)])
    );

    await prisma.$transaction(
      async (tx) => {
        await syncProductPlatformPricesBatch(tx, {
          platformId: data.platformId,
          shippingTableId,
          feeTableId,
          items: data.items,
        });
      },
      { timeout: 30000 }
    );

    await recordPriceCostHistoryEntries(
      data.items
        .filter((item) => item.salePrice > 0)
        .map((item) => ({
          productId: item.productId,
          platformId: data.platformId,
          eventType: "sale_price" as const,
          previousValue: prevPriceByProductId.get(item.productId) ?? null,
          newValue: item.salePrice,
          source: "calculator",
          userId: auth.user.id,
          userName: auth.user.name,
        }))
    );

    const saved = await prisma.productPlatformPrice.findMany({
      where: { platformId: data.platformId },
      orderBy: { productId: "asc" },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "pricing",
      entityId: data.platformId,
      summary: `Salvou preços de ${data.items.length} produto(s) na calculadora (plataforma #${data.platformId}).`,
      details: { platformId: data.platformId, shippingTableId, feeTableId, itemCount: data.items.length },
      request,
    });

    return NextResponse.json({
      prices: saved.map(serializeProductPlatformPrice),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível salvar os preços da calculadora."
    );
  }
}
