import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeFeeRule } from "@/lib/serializers";
import { feeRuleUpdateSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string; tableId: string; ruleId: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("platforms:edit");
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

    const existing = await prisma.feeRule.findFirst({
      where: {
        id: ruleId,
        tableId,
        table: { platformId },
      },
      include: {
        table: { select: { name: true } },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Faixa de taxa não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = feeRuleUpdateSchema.parse(body);

    const nextMin =
      data.priceMin !== undefined ? data.priceMin : Number(existing.priceMin);
    const nextMax =
      data.priceMax !== undefined
        ? data.priceMax
        : existing.priceMax !== null
          ? Number(existing.priceMax)
          : null;

    if (nextMax !== null && nextMax < nextMin) {
      return NextResponse.json(
        { error: "O preço máximo deve ser maior ou igual ao preço mínimo." },
        { status: 400 }
      );
    }

    const updated = await prisma.feeRule.update({
      where: { id: ruleId },
      data,
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "fee_table",
      entityId: tableId,
      summary: `Atualizou faixa na tabela de taxas "${existing.table.name}".`,
      details: { platformId, tableId, ruleId },
      request,
    });

    return NextResponse.json({ rule: serializeFeeRule(updated) });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar a faixa de taxa.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("platforms:edit");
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

    const existing = await prisma.feeRule.findFirst({
      where: {
        id: ruleId,
        tableId,
        table: { platformId },
      },
      include: {
        table: { select: { name: true } },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Faixa de taxa não encontrada." },
        { status: 404 }
      );
    }

    await prisma.feeRule.delete({
      where: { id: ruleId },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "fee_table",
      entityId: tableId,
      summary: `Removeu faixa da tabela de taxas "${existing.table.name}".`,
      details: { platformId, tableId, ruleId },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir a faixa de taxa.");
  }
}
