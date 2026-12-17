import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { normalizeWarehouseType } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { warehouseUpdateSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("inventory:manage");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const warehouseId = parsePositiveInt(id);
    if (!warehouseId) {
      return NextResponse.json(
        { error: "ID de depósito inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.warehouse.findUnique({
      where: { id: warehouseId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Depósito não encontrado." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = warehouseUpdateSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.warehouse.updateMany({
          where: { id: { not: warehouseId } },
          data: { isDefault: false },
        });
      }
      return tx.warehouse.update({
        where: { id: warehouseId },
        data,
      });
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "inventory",
      entityId: updated.id,
      summary: `Atualizou depósito "${updated.name}".`,
      request,
    });

    return NextResponse.json({
      warehouse: {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        type: normalizeWarehouseType(updated.type),
        isDefault: updated.isDefault,
        active: updated.active,
        notes: updated.notes,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar o depósito.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("inventory:manage");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const warehouseId = parsePositiveInt(id);
    if (!warehouseId) {
      return NextResponse.json(
        { error: "ID de depósito inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.warehouse.findUnique({
      where: { id: warehouseId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Depósito não encontrado." },
        { status: 404 }
      );
    }

    if (existing.isDefault) {
      return NextResponse.json(
        { error: "Não é possível excluir o depósito padrão do sistema." },
        { status: 400 }
      );
    }

    const nonZeroBalance = await prisma.stockBalance.findFirst({
      where: {
        warehouseId,
        OR: [{ quantityOnHand: { not: 0 } }, { quantityReserved: { not: 0 } }],
      },
      select: { id: true },
    });

    if (nonZeroBalance) {
      return NextResponse.json(
        {
          error:
            "Este depósito ainda possui saldo ou reserva. Transfira ou zere os saldos antes de excluir.",
        },
        { status: 400 }
      );
    }

    await prisma.warehouse.delete({
      where: { id: warehouseId },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "inventory",
      entityId: existing.id,
      summary: `Excluiu depósito "${existing.name}".`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir o depósito.");
  }
}
