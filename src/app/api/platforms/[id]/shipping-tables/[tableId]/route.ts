import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeShippingTable } from "@/lib/serializers";
import { shippingTableUpdateSchema, slugify } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string; tableId: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("shipping:manage");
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

    const existing = await prisma.shippingTable.findFirst({
      where: { id: tableId, platformId },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Tabela de frete não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = shippingTableUpdateSchema.parse(body);

    const updateData: Record<string, unknown> = { ...data };
    if (data.slug === undefined && data.name !== undefined && body.slug === "") {
      updateData.slug = slugify(data.name);
    }

    const updated = await prisma.shippingTable.update({
      where: { id: tableId },
      data: updateData,
      include: {
        rules: {
          orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }],
        },
      },
    });

    return NextResponse.json({ table: serializeShippingTable(updated) });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar a tabela de frete.");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("shipping:manage");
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

    const existing = await prisma.shippingTable.findFirst({
      where: { id: tableId, platformId },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Tabela de frete não encontrada." },
        { status: 404 }
      );
    }

    await prisma.shippingTable.delete({
      where: { id: tableId },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir a tabela de frete.");
  }
}
