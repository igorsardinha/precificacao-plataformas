import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeSpecialNegotiation } from "@/lib/serializers";
import { specialNegotiationUpdateSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("negotiations:edit");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const negotiationId = parsePositiveInt(id);
    if (!negotiationId) {
      return NextResponse.json(
        { error: "ID de condição comercial inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.specialNegotiation.findUnique({
      where: { id: negotiationId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Condição comercial não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = specialNegotiationUpdateSchema.parse(body);

    const nextValidFrom =
      data.validFrom !== undefined ? data.validFrom : existing.validFrom;
    const nextValidUntil =
      data.validUntil !== undefined ? data.validUntil : existing.validUntil;

    if (nextValidFrom && nextValidUntil && nextValidUntil < nextValidFrom) {
      return NextResponse.json(
        {
          error: "A data final deve ser igual ou posterior à data inicial.",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.specialNegotiation.update({
      where: { id: negotiationId },
      data,
      include: {
        product: {
          select: { id: true, sku: true, ean: true, name: true, costPrice: true },
        },
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "negotiation",
      entityId: updated.id,
      summary: `Atualizou condição comercial #${updated.id} (${updated.product.sku}).`,
      details: { sku: updated.product.sku, purchasePrice: Number(updated.purchasePrice), active: updated.active },
      request,
    });

    return NextResponse.json({
      negotiation: serializeSpecialNegotiation(updated),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível atualizar a condição comercial."
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("negotiations:delete");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const negotiationId = parsePositiveInt(id);
    if (!negotiationId) {
      return NextResponse.json(
        { error: "ID de condição comercial inválido." },
        { status: 400 }
      );
    }

    const deletedNeg = await prisma.specialNegotiation.delete({
      where: { id: negotiationId },
      include: { product: { select: { sku: true } } },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "negotiation",
      entityId: deletedNeg.id,
      summary: `Excluiu condição comercial #${deletedNeg.id} (${deletedNeg.product.sku}).`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível excluir a condição comercial."
    );
  }
}
