import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { prisma } from "@/lib/prisma";
import {
  matchScannedBarcodeToProduct,
  normalizeStockCountStatus,
} from "@/lib/stock-count";
import {
  resolveStockCountByToken,
  serializeStockCountItem,
} from "@/lib/stock-count-server";
import { getSystemParameters } from "@/lib/system-parameters";
import { stockCountMobileItemSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const sysParams = await getSystemParameters();
    if (!sysParams.enableInventoryManagement) {
      return NextResponse.json(
        { error: "A Gestão de Estoque está desativada no sistema." },
        { status: 400 }
      );
    }

    const { token } = await context.params;
    const session = await resolveStockCountByToken(token);

    if (!session) {
      return NextResponse.json(
        { error: "Token de contagem inválido ou não encontrado." },
        { status: 404 }
      );
    }

    const status = normalizeStockCountStatus(session.status);
    if (status !== "open") {
      return NextResponse.json(
        {
          error:
            status === "finished" || status === "applied"
              ? "Esta contagem já foi finalizada."
              : "Esta contagem foi cancelada.",
        },
        { status: 410 }
      );
    }

    if (session.expiresAt <= new Date()) {
      return NextResponse.json(
        {
          error:
            "O QR Code desta contagem expirou. Gere um novo no sistema web.",
        },
        { status: 410 }
      );
    }

    const body = await request.json();
    const payload = stockCountMobileItemSchema.parse(body);

    if (payload.action === "start") {
      const startedAt = session.startedAt ?? new Date();
      if (!session.startedAt) {
        await prisma.stockCountSession.update({
          where: { id: session.id },
          data: { startedAt },
        });
      }
      return NextResponse.json({
        ok: true,
        startedAt: startedAt.toISOString(),
      });
    }

    if (payload.action === "scan") {
      const products = await prisma.product.findMany({
        select: { id: true, sku: true, ean: true, name: true, isKit: true },
      });

      const match = matchScannedBarcodeToProduct(payload.code, products);
      if (!match) {
        return NextResponse.json(
          {
            error: `Produto não encontrado para o código "${payload.code}".`,
            code: payload.code,
          },
          { status: 404 }
        );
      }

      if (match.product.isKit) {
        return NextResponse.json(
          {
            isKit: true,
            error: `O SKU ${match.product.sku} é um Kit. Escaneie os produtos componentes individuais.`,
          },
          { status: 400 }
        );
      }

      const now = new Date();
      const updatedItem = await prisma.$transaction(async (tx) => {
        if (!session.startedAt) {
          await tx.stockCountSession.update({
            where: { id: session.id },
            data: { startedAt: now },
          });
        }

        return tx.stockCountItem.upsert({
          where: {
            sessionId_productId: {
              sessionId: session.id,
              productId: match.product.id,
            },
          },
          update: {
            countedQuantity: { increment: payload.delta },
            scanCount: { increment: 1 },
            scannedCode: payload.code,
            lastScannedAt: now,
          },
          create: {
            sessionId: session.id,
            productId: match.product.id,
            countedQuantity: payload.delta,
            scannedCode: payload.code,
            scanCount: 1,
            lastScannedAt: now,
          },
          include: {
            product: { select: { id: true, sku: true, ean: true, name: true } },
          },
        });
      });

      const allItems = await prisma.stockCountItem.findMany({
        where: { sessionId: session.id },
        orderBy: [{ lastScannedAt: "desc" }, { id: "desc" }],
        include: {
          product: { select: { id: true, sku: true, ean: true, name: true } },
        },
      });

      return NextResponse.json({
        matchedBy: match.matchedBy,
        matchedProduct: {
          id: match.product.id,
          sku: match.product.sku,
          ean: match.product.ean,
          name: match.product.name,
        },
        item: serializeStockCountItem(updatedItem),
        items: allItems.map(serializeStockCountItem),
      });
    }

    if (payload.action === "set_quantity") {
      if (payload.quantity === 0) {
        await prisma.stockCountItem.deleteMany({
          where: { sessionId: session.id, productId: payload.productId },
        });
      } else {
        await prisma.stockCountItem.updateMany({
          where: { sessionId: session.id, productId: payload.productId },
          data: {
            countedQuantity: payload.quantity,
            lastScannedAt: new Date(),
          },
        });
      }

      const allItems = await prisma.stockCountItem.findMany({
        where: { sessionId: session.id },
        orderBy: [{ lastScannedAt: "desc" }, { id: "desc" }],
        include: {
          product: { select: { id: true, sku: true, ean: true, name: true } },
        },
      });

      return NextResponse.json({
        items: allItems.map(serializeStockCountItem),
      });
    }

    // remove
    await prisma.stockCountItem.deleteMany({
      where: { sessionId: session.id, productId: payload.productId },
    });

    const allItems = await prisma.stockCountItem.findMany({
      where: { sessionId: session.id },
      orderBy: [{ lastScannedAt: "desc" }, { id: "desc" }],
      include: {
        product: { select: { id: true, sku: true, ean: true, name: true } },
      },
    });

    return NextResponse.json({
      items: allItems.map(serializeStockCountItem),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível registrar o item na contagem mobile."
    );
  }
}
