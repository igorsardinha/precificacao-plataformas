import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeFeeRule } from "@/lib/serializers";
import { feeRuleSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string; tableId: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function POST(request: Request, context: RouteContext) {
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

    const table = await prisma.feeTable.findFirst({
      where: { id: tableId, platformId },
      select: { id: true, name: true },
    });

    if (!table) {
      return NextResponse.json(
        { error: "Tabela de taxas não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = feeRuleSchema.parse(body);

    const duplicate = await prisma.feeRule.findFirst({
      where: {
        tableId,
        priceMin: data.priceMin,
        priceMax: data.priceMax,
      },
      select: { id: true },
    });

    if (duplicate) {
      return NextResponse.json(
        {
          error:
            "Já existe uma faixa cadastrada com este preço mínimo e máximo.",
        },
        { status: 409 }
      );
    }

    const rule = await prisma.feeRule.create({
      data: {
        tableId,
        priceMin: data.priceMin,
        priceMax: data.priceMax,
        commissionRate: data.commissionRate,
        fixedFee: data.fixedFee,
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "fee_table",
      entityId: table.id,
      summary: `Adicionou faixa na tabela "${table.name}" (${data.commissionRate}% + R$ ${data.fixedFee.toFixed(2)}).`,
      details: { platformId, tableId, ruleId: rule.id },
      request,
    });

    return NextResponse.json({ rule: serializeFeeRule(rule) }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Não foi possível adicionar a faixa de taxa.");
  }
}
