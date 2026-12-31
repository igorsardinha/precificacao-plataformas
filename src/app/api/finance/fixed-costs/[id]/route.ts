import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { normalizeFixedCostCategory } from "@/lib/break-even-abc";
import { prisma } from "@/lib/prisma";
import { monthlyFixedCostUpdateSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parseId(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("finance:manage");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const costId = parseId(id);
    if (!costId) {
      return NextResponse.json(
        { error: "ID de custo fixo inválido." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const data = monthlyFixedCostUpdateSchema.parse(body);

    const updated = await prisma.monthlyFixedCost.update({
      where: { id: costId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.amount !== undefined ? { amount: data.amount } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
        ...(data.notes !== undefined ? { notes: data.notes ?? null } : {}),
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "finance",
      entityId: updated.id,
      summary: `Atualizou custo fixo mensal "${updated.name}" (R$ ${Number(updated.amount).toFixed(2)}).`,
      details: {
        category: updated.category,
        amount: Number(updated.amount),
        active: updated.active,
      },
      request,
    });

    return NextResponse.json({
      fixedCost: {
        id: updated.id,
        name: updated.name,
        category: normalizeFixedCostCategory(updated.category),
        amount: Number(updated.amount),
        active: updated.active,
        notes: updated.notes,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível atualizar o custo fixo mensal."
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("finance:manage");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const costId = parseId(id);
    if (!costId) {
      return NextResponse.json(
        { error: "ID de custo fixo inválido." },
        { status: 400 }
      );
    }

    const deleted = await prisma.monthlyFixedCost.delete({
      where: { id: costId },
      select: { id: true, name: true },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "finance",
      entityId: deleted.id,
      summary: `Removeu custo fixo mensal "${deleted.name}".`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível excluir o custo fixo mensal."
    );
  }
}
