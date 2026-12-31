import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildStockCountReconciliation } from "@/lib/stock-count";
import {
  resolveRequestOrigin,
  serializeStockCountSession,
  STOCK_COUNT_SESSION_INCLUDE,
} from "@/lib/stock-count-server";
import { getSystemParameters } from "@/lib/system-parameters";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission([
      "inventory:view",
      "inventory:count",
    ]);
    if (auth.response) return auth.response;

    const sysParams = await getSystemParameters();
    if (!sysParams.enableInventoryManagement) {
      return NextResponse.json(
        {
          error:
            "A Gestão de Estoque está desativada nos Parâmetros do Sistema.",
        },
        { status: 400 }
      );
    }

    const { id } = await context.params;
    const sessionId = parsePositiveInt(id);
    if (!sessionId) {
      return NextResponse.json(
        { error: "ID de contagem inválido." },
        { status: 400 }
      );
    }

    const rawSession = await prisma.stockCountSession.findUnique({
      where: { id: sessionId },
      include: STOCK_COUNT_SESSION_INCLUDE,
    });

    if (!rawSession) {
      return NextResponse.json(
        { error: "Sessão de contagem não encontrada." },
        { status: 404 }
      );
    }

    const [allNonKitProducts, balances] = await Promise.all([
      prisma.product.findMany({
        where: { isKit: false },
        orderBy: { sku: "asc" },
        select: { id: true, sku: true, ean: true, name: true },
      }),
      prisma.stockBalance.findMany({
        where: { warehouseId: rawSession.warehouseId },
        select: { productId: true, quantityOnHand: true },
      }),
    ]);

    const warehouseBalances = new Map(
      balances.map((b) => [b.productId, b.quantityOnHand])
    );

    const countedItems = rawSession.items.map((item) => ({
      productId: item.productId,
      countedQuantity: item.countedQuantity,
      scanCount: item.scanCount,
    }));

    const reconciliation = buildStockCountReconciliation({
      countedItems,
      warehouseBalances,
      allNonKitProducts,
      zeroUncounted: false,
    });

    const countedIds = new Set(countedItems.map((c) => c.productId));
    const uncountedWithStockRows = allNonKitProducts
      .filter((p) => !countedIds.has(p.id) && (warehouseBalances.get(p.id) ?? 0) > 0)
      .map((p) => {
        const sysQty = warehouseBalances.get(p.id) ?? 0;
        return {
          productId: p.id,
          sku: p.sku,
          ean: p.ean,
          name: p.name,
          systemQuantity: sysQty,
          countedQuantity: 0,
          difference: -sysQty,
          status: "shortage" as const,
          wasCounted: false,
          scanCount: 0,
        };
      });

    const sessionDto = serializeStockCountSession(rawSession);
    let mobileUrl: string | null = null;
    let qrCodeDataUrl: string | null = null;
    if (sessionDto.mobilePath) {
      mobileUrl = `${resolveRequestOrigin(request)}${sessionDto.mobilePath}`;
      qrCodeDataUrl = await QRCode.toDataURL(mobileUrl, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: "M",
      });
    }

    return NextResponse.json({
      session: sessionDto,
      mobileUrl,
      qrCodeDataUrl,
      reconciliation,
      uncountedWithStockRows,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar os detalhes da contagem."
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("inventory:count");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const sessionId = parsePositiveInt(id);
    if (!sessionId) {
      return NextResponse.json(
        { error: "ID de contagem inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.stockCountSession.findUnique({
      where: { id: sessionId },
      select: { id: true, title: true, status: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Sessão de contagem não encontrada." },
        { status: 404 }
      );
    }

    if (existing.status === "applied") {
      return NextResponse.json(
        { error: "Não é possível cancelar um balanço já aplicado ao estoque." },
        { status: 400 }
      );
    }

    const updated = await prisma.stockCountSession.update({
      where: { id: sessionId },
      data: {
        status: "cancelled",
        tokenEncrypted: "",
      },
      include: STOCK_COUNT_SESSION_INCLUDE,
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "inventory",
      entityId: sessionId,
      summary: `Cancelou sessão de contagem mobile "${existing.title}".`,
      request,
    });

    return NextResponse.json({
      session: serializeStockCountSession(updated),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível cancelar a sessão de contagem."
    );
  }
}
