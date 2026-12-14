import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeFeeTable } from "@/lib/serializers";
import { feeTableUpdateSchema, slugify } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string; tableId: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("platforms:edit");
    if (auth.response) return auth.response;

    const { id, tableId: rawTableId } = await context.params;
    const platformId = parsePositiveInt(id);
    const tableId = parsePositiveInt(rawTableId);

    if (!platformId || !tableId) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.feeTable.findFirst({
      where: { id: tableId, platformId },
      select: { id: true, name: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Tabela de taxas não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = feeTableUpdateSchema.parse(body);

    const updateData: Record<string, unknown> = { ...data };
    if (data.slug === undefined && data.name !== undefined && body.slug === "") {
      updateData.slug = slugify(data.name);
    }

    const updated = await prisma.feeTable.update({
      where: { id: tableId },
      data: updateData,
      include: {
        rules: {
          orderBy: { priceMin: "asc" },
        },
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "fee_table",
      entityId: updated.id,
      summary: `Atualizou tabela de taxas "${updated.name}".`,
      details: { platformId },
      request,
    });

    return NextResponse.json({ table: serializeFeeTable(updated) });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível atualizar a tabela de taxas."
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("platforms:edit");
    if (auth.response) return auth.response;

    const { id, tableId: rawTableId } = await context.params;
    const platformId = parsePositiveInt(id);
    const tableId = parsePositiveInt(rawTableId);

    if (!platformId || !tableId) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.feeTable.findFirst({
      where: { id: tableId, platformId },
      select: { id: true, name: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Tabela de taxas não encontrada." },
        { status: 404 }
      );
    }

    await prisma.feeTable.delete({
      where: { id: tableId },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "fee_table",
      entityId: existing.id,
      summary: `Excluiu tabela de taxas "${existing.name}".`,
      details: { platformId },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir a tabela de taxas.");
  }
}
