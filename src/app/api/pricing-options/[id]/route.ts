import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializePricingOption } from "@/lib/serializers";
import { pricingCategoryUpdateSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("pricing_options:manage");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const optionId = parsePositiveInt(id);
    if (!optionId) {
      return NextResponse.json({ error: "ID inválido." }, { status: 400 });
    }

    const body = await request.json();
    const data = pricingCategoryUpdateSchema.parse(body);

    if (data.kind === "table_type") {
      const existing = await prisma.pricingTableType.findUnique({
        where: { id: optionId },
        select: { id: true },
      });
      if (!existing) {
        return NextResponse.json(
          { error: "Tipo de tabela não encontrado." },
          { status: 404 }
        );
      }

      if (data.name !== undefined) {
        const duplicate = await prisma.pricingTableType.findFirst({
          where: {
            id: { not: optionId },
            name: { equals: data.name, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (duplicate) {
          return NextResponse.json(
            { error: `Já existe um tipo de tabela com o nome "${data.name}".` },
            { status: 409 }
          );
        }
      }

      const updated = await prisma.pricingTableType.update({
        where: { id: optionId },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.active !== undefined ? { active: data.active } : {}),
        },
        include: { _count: { select: { pricingTables: true } } },
      });

      return NextResponse.json({ item: serializePricingOption(updated) });
    }

    const existing = await prisma.pricingType.findUnique({
      where: { id: optionId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Tipo de precificação não encontrado." },
        { status: 404 }
      );
    }

    if (data.name !== undefined) {
      const duplicate = await prisma.pricingType.findFirst({
        where: {
          id: { not: optionId },
          name: { equals: data.name, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicate) {
        return NextResponse.json(
          {
            error: `Já existe um tipo de precificação com o nome "${data.name}".`,
          },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.pricingType.update({
      where: { id: optionId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
      include: { _count: { select: { pricingTables: true } } },
    });

    return NextResponse.json({ item: serializePricingOption(updated) });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar o tipo.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("pricing_options:manage");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const optionId = parsePositiveInt(id);
    if (!optionId) {
      return NextResponse.json({ error: "ID inválido." }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("kind");
    if (kind !== "table_type" && kind !== "pricing_type") {
      return NextResponse.json(
        { error: "Parâmetro kind inválido (use table_type ou pricing_type)." },
        { status: 400 }
      );
    }

    if (kind === "table_type") {
      const existing = await prisma.pricingTableType.findUnique({
        where: { id: optionId },
        select: { id: true },
      });
      if (!existing) {
        return NextResponse.json(
          { error: "Tipo de tabela não encontrado." },
          { status: 404 }
        );
      }
      await prisma.pricingTableType.delete({ where: { id: optionId } });
      return NextResponse.json({ ok: true });
    }

    const existing = await prisma.pricingType.findUnique({
      where: { id: optionId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Tipo de precificação não encontrado." },
        { status: 404 }
      );
    }
    await prisma.pricingType.delete({ where: { id: optionId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir o tipo.");
  }
}
