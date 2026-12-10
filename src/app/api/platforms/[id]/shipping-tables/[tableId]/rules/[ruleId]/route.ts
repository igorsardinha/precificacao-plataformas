import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeShippingRule } from "@/lib/serializers";
import { shippingRuleUpdateSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string; tableId: string; ruleId: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("shipping:manage");
    if (auth.response) return auth.response;

    const { id, tableId: rawTableId, ruleId: rawRuleId } = await context.params;
    const platformId = parsePositiveInt(id);
    const tableId = parsePositiveInt(rawTableId);
    const ruleId = parsePositiveInt(rawRuleId);

    if (!platformId || !tableId || !ruleId) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.shippingCostRule.findFirst({
      where: {
        id: ruleId,
        tableId,
        table: { platformId },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Regra de frete não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = shippingRuleUpdateSchema.parse(body);

    const nextWeightMin = data.weightMinKg ?? Number(existing.weightMinKg);
    const nextWeightMax =
      data.weightMaxKg !== undefined
        ? data.weightMaxKg
        : existing.weightMaxKg !== null
          ? Number(existing.weightMaxKg)
          : null;
    const nextPriceMin = data.priceMin ?? Number(existing.priceMin);
    const nextPriceMax =
      data.priceMax !== undefined
        ? data.priceMax
        : existing.priceMax !== null
          ? Number(existing.priceMax)
          : null;

    if (nextWeightMax !== null && nextWeightMax <= nextWeightMin) {
      return NextResponse.json(
        { error: "O peso máximo deve ser maior que o peso mínimo." },
        { status: 400 }
      );
    }

    if (nextPriceMax !== null && nextPriceMax < nextPriceMin) {
      return NextResponse.json(
        { error: "O preço máximo deve ser maior ou igual ao preço mínimo." },
        { status: 400 }
      );
    }

    const updated = await prisma.shippingCostRule.update({
      where: { id: ruleId },
      data,
    });

    return NextResponse.json({ rule: serializeShippingRule(updated) });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar a regra de frete.");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("shipping:manage");
    if (auth.response) return auth.response;

    const { id, tableId: rawTableId, ruleId: rawRuleId } = await context.params;
    const platformId = parsePositiveInt(id);
    const tableId = parsePositiveInt(rawTableId);
    const ruleId = parsePositiveInt(rawRuleId);

    if (!platformId || !tableId || !ruleId) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.shippingCostRule.findFirst({
      where: {
        id: ruleId,
        tableId,
        table: { platformId },
      },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Regra de frete não encontrada." },
        { status: 404 }
      );
    }

    await prisma.shippingCostRule.delete({
      where: { id: ruleId },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir a regra de frete.");
  }
}
