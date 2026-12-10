import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { syncProductPlatformPricesBatch } from "@/lib/db-batch";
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
    const [platform, table] = await Promise.all([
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

    await prisma.$transaction(
      async (tx) => {
        await syncProductPlatformPricesBatch(tx, {
          platformId: data.platformId,
          shippingTableId,
          items: data.items,
        });
      },
      { timeout: 30000 }
    );

    const saved = await prisma.productPlatformPrice.findMany({
      where: { platformId: data.platformId },
      orderBy: { productId: "asc" },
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
