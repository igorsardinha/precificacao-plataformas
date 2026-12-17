import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { loadInventorySnapshot } from "@/lib/inventory-server";
import { prisma } from "@/lib/prisma";
import { getSystemParameters } from "@/lib/system-parameters";
import { stockBalanceConfigSchema } from "@/lib/validators";

export async function PATCH(request: Request) {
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
    const data = stockBalanceConfigSchema.parse(body);

    const [product, warehouse] = await Promise.all([
      prisma.product.findUnique({
        where: { id: data.productId },
        select: { id: true, sku: true },
      }),
      prisma.warehouse.findUnique({
        where: { id: data.warehouseId },
        select: { id: true, name: true },
      }),
    ]);

    if (!product || !warehouse) {
      return NextResponse.json(
        { error: "Produto ou depósito não encontrado." },
        { status: 404 }
      );
    }

    await prisma.stockBalance.upsert({
      where: {
        productId_warehouseId: {
          productId: data.productId,
          warehouseId: data.warehouseId,
        },
      },
      update: {
        minStock: data.minStock,
        safetyBuffer: data.safetyBuffer,
      },
      create: {
        productId: data.productId,
        warehouseId: data.warehouseId,
        quantityOnHand: 0,
        quantityReserved: 0,
        minStock: data.minStock,
        safetyBuffer: data.safetyBuffer,
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "inventory",
      entityId: product.id,
      summary: `Atualizou mínimo (${data.minStock}) e buffer (${data.safetyBuffer}) de ${product.sku} em "${warehouse.name}".`,
      request,
    });

    const snapshot = await loadInventorySnapshot();
    return NextResponse.json(snapshot);
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível atualizar os parâmetros de estoque do SKU."
    );
  }
}
