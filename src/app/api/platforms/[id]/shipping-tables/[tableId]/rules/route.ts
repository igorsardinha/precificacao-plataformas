import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeShippingRule } from "@/lib/serializers";
import { shippingRuleSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string; tableId: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function POST(request: Request, context: RouteContext) {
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

    const table = await prisma.shippingTable.findFirst({
      where: { id: tableId, platformId },
      select: { id: true },
    });

    if (!table) {
      return NextResponse.json(
        { error: "Tabela de frete não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = shippingRuleSchema.parse(body);

    const duplicate = await prisma.shippingCostRule.findFirst({
      where: {
        tableId,
        weightMinKg: data.weightMinKg,
        weightMaxKg: data.weightMaxKg,
        priceMin: data.priceMin,
        priceMax: data.priceMax,
      },
      select: { id: true },
    });

    if (duplicate) {
      return NextResponse.json(
        {
          error:
            "Já existe uma regra cadastrada exatamente para esta faixa de peso e preço.",
        },
        { status: 409 }
      );
    }

    const rule = await prisma.shippingCostRule.create({
      data: {
        tableId,
        weightMinKg: data.weightMinKg,
        weightMaxKg: data.weightMaxKg,
        priceMin: data.priceMin,
        priceMax: data.priceMax,
        cost: data.cost,
      },
    });

    return NextResponse.json(
      { rule: serializeShippingRule(rule) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível adicionar a faixa de custo.");
  }
}
