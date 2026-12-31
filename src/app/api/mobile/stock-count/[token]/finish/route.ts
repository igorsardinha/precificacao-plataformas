import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { normalizeStockCountStatus } from "@/lib/stock-count";
import { resolveStockCountByToken } from "@/lib/stock-count-server";
import { getSystemParameters } from "@/lib/system-parameters";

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
    if (status === "finished" || status === "applied") {
      const totalUnits = session.items.reduce(
        (sum, item) => sum + item.countedQuantity,
        0
      );
      return NextResponse.json({
        ok: true,
        status,
        finishedAt: session.finishedAt?.toISOString() ?? null,
        totalSkus: session.items.length,
        totalUnits,
      });
    }

    if (status === "cancelled") {
      return NextResponse.json(
        { error: "Esta contagem foi cancelada no sistema web." },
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

    const finishedAt = new Date();
    const totalSkus = session.items.length;
    const totalUnits = session.items.reduce(
      (sum, item) => sum + item.countedQuantity,
      0
    );

    await prisma.stockCountSession.update({
      where: { id: session.id },
      data: {
        status: "finished",
        finishedAt,
        tokenEncrypted: "",
      },
    });

    await recordAuditLog({
      userName: "Contagem Mobile (QR Code)",
      action: "UPDATE",
      entity: "inventory",
      entityId: session.id,
      summary: `Finalizou contagem mobile "${session.title}" (${totalSkus} SKU(s), ${totalUnits} un.).`,
      details: {
        sessionId: session.id,
        warehouseId: session.warehouseId,
        totalSkus,
        totalUnits,
      },
      request,
    });

    return NextResponse.json({
      ok: true,
      status: "finished",
      finishedAt: finishedAt.toISOString(),
      totalSkus,
      totalUnits,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível finalizar a contagem mobile."
    );
  }
}
