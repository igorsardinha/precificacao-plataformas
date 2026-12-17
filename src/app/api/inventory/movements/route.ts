import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import {
  applyStockMovementTx,
  loadInventorySnapshot,
} from "@/lib/inventory-server";
import { prisma } from "@/lib/prisma";
import { getSystemParameters } from "@/lib/system-parameters";
import { stockMovementCreateSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("inventory:manage");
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

    const body = await request.json();
    const data = stockMovementCreateSchema.parse(body);

    const [product, warehouse, destWarehouse] = await Promise.all([
      prisma.product.findUnique({
        where: { id: data.productId },
        include: {
          kitItems: {
            select: { componentProductId: true, quantity: true },
          },
        },
      }),
      prisma.warehouse.findUnique({
        where: { id: data.warehouseId },
        select: { id: true, name: true },
      }),
      data.destinationWarehouseId
        ? prisma.warehouse.findUnique({
            where: { id: data.destinationWarehouseId },
            select: { id: true, name: true },
          })
        : Promise.resolve(null),
    ]);

    if (!product) {
      return NextResponse.json(
        { error: "Produto não encontrado." },
        { status: 404 }
      );
    }
    if (!warehouse) {
      return NextResponse.json(
        { error: "Depósito de origem não encontrado." },
        { status: 404 }
      );
    }
    if (data.type === "TRANSFER" && !destWarehouse) {
      return NextResponse.json(
        { error: "Depósito de destino não encontrado." },
        { status: 404 }
      );
    }

    try {
      await prisma.$transaction(async (tx) => {
        await applyStockMovementTx(tx, {
          product: {
            id: product.id,
            sku: product.sku,
            name: product.name,
            isKit: product.isKit,
            kitItems: product.kitItems,
          },
          warehouseId: warehouse.id,
          destinationWarehouseId: destWarehouse?.id ?? null,
          type: data.type,
          quantity: data.quantity,
          unitCost: data.unitCost ?? null,
          updateProductCostPrice: data.updateProductCostPrice,
          allowNegativeStock: sysParams.allowNegativeStock,
          defaultMinStock: sysParams.defaultMinStock,
          defaultSafetyBuffer: sysParams.defaultSafetyBuffer,
          reference: data.reference ?? null,
          notes: data.notes ?? null,
          userId: auth.user.id,
          userName: auth.user.name,
        });
      });
    } catch (txError) {
      if (txError instanceof Error) {
        return NextResponse.json({ error: txError.message }, { status: 400 });
      }
      throw txError;
    }

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "inventory",
      entityId: product.id,
      summary: `Movimentou estoque (${data.type}) de ${product.sku}: qtd ${data.quantity} em "${warehouse.name}".`,
      details: {
        sku: product.sku,
        type: data.type,
        quantity: data.quantity,
        warehouse: warehouse.name,
      },
      request,
    });

    const snapshot = await loadInventorySnapshot();
    return NextResponse.json(snapshot, { status: 201 });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível registrar a movimentação de estoque."
    );
  }
}
