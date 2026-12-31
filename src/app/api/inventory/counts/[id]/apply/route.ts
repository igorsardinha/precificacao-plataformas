import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { loadInventorySnapshot } from "@/lib/inventory-server";
import { prisma } from "@/lib/prisma";
import { buildStockCountReconciliation } from "@/lib/stock-count";
import {
  loadStockCountSessions,
  serializeStockCountSession,
  STOCK_COUNT_SESSION_INCLUDE,
} from "@/lib/stock-count-server";
import { getSystemParameters } from "@/lib/system-parameters";
import { stockCountApplySchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("inventory:count");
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
    const sessionId = Number(id);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      return NextResponse.json(
        { error: "ID de contagem inválido." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const data = stockCountApplySchema.parse(body);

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

    if (rawSession.status !== "finished") {
      return NextResponse.json(
        {
          error:
            rawSession.status === "open"
              ? "A contagem ainda está aberta no celular. Finalize no aplicativo mobile antes de aplicar o balanço."
              : "Este balanço já foi aplicado ou cancelado.",
        },
        { status: 400 }
      );
    }

    const overrides = new Map<number, number>(
      data.overrides.map((item) => [item.productId, item.countedQuantity])
    );

    let appliedCount = 0;
    let movementsCreated = 0;

    const updatedSession = await prisma.$transaction(
      async (tx) => {
        const [allNonKitProducts, balances] = await Promise.all([
          tx.product.findMany({
            where: { isKit: false },
            select: { id: true, sku: true, ean: true, name: true },
          }),
          tx.stockBalance.findMany({
            where: { warehouseId: rawSession.warehouseId },
            select: { productId: true, quantityOnHand: true },
          }),
        ]);

        const warehouseBalances = new Map(
          balances.map((b) => [b.productId, b.quantityOnHand])
        );

        const reconciliation = buildStockCountReconciliation({
          countedItems: rawSession.items.map((item) => ({
            productId: item.productId,
            countedQuantity: item.countedQuantity,
            scanCount: item.scanCount,
          })),
          warehouseBalances,
          allNonKitProducts,
          zeroUncounted: data.zeroUncounted,
          overrides,
        });

        for (const row of reconciliation.rows) {
          const existsInWarehouse = warehouseBalances.has(row.productId);
          if (row.difference === 0 && existsInWarehouse) {
            continue;
          }

          await tx.stockBalance.upsert({
            where: {
              productId_warehouseId: {
                productId: row.productId,
                warehouseId: rawSession.warehouseId,
              },
            },
            update: {
              quantityOnHand: row.countedQuantity,
            },
            create: {
              productId: row.productId,
              warehouseId: rawSession.warehouseId,
              quantityOnHand: row.countedQuantity,
              quantityReserved: 0,
              minStock: sysParams.defaultMinStock,
              safetyBuffer: sysParams.defaultSafetyBuffer,
            },
          });
          appliedCount += 1;

          if (row.difference !== 0) {
            await tx.stockMovement.create({
              data: {
                productId: row.productId,
                warehouseId: rawSession.warehouseId,
                type: "ADJUSTMENT",
                quantityDelta: row.difference,
                previousBalance: row.systemQuantity,
                newBalance: row.countedQuantity,
                reference: `BALANCO:#${rawSession.id}`,
                notes: data.notes ?? `Balanço mobile — ${rawSession.title}`,
                userId: auth.user.id,
                userName: auth.user.name,
              },
            });
            movementsCreated += 1;
          }
        }

        return tx.stockCountSession.update({
          where: { id: rawSession.id },
          data: {
            status: "applied",
            tokenEncrypted: "",
            appliedAt: new Date(),
            appliedByUserId: auth.user.id,
            appliedByUserName: auth.user.name,
            notes: data.notes ?? rawSession.notes,
          },
          include: STOCK_COUNT_SESSION_INCLUDE,
        });
      },
      { timeout: 30000 }
    );

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "inventory",
      entityId: rawSession.id,
      summary: `Aplicou balanço mobile "${rawSession.title}": ${appliedCount} saldo(s) ajustado(s), ${movementsCreated} lançamento(s) no Kardex.`,
      details: {
        sessionId: rawSession.id,
        warehouseId: rawSession.warehouseId,
        zeroUncounted: data.zeroUncounted,
        appliedCount,
        movementsCreated,
      },
      request,
    });

    const [snapshot, sessions] = await Promise.all([
      loadInventorySnapshot(),
      loadStockCountSessions(),
    ]);

    return NextResponse.json({
      session: serializeStockCountSession(updatedSession),
      appliedCount,
      movementsCreated,
      snapshot,
      sessions,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível aplicar o balanço de estoque."
    );
  }
}
