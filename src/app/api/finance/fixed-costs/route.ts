import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import {
  normalizeFixedCostCategory,
  type MonthlyFixedCostDTO,
} from "@/lib/break-even-abc";
import { prisma } from "@/lib/prisma";
import { monthlyFixedCostCreateSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

function serializeFixedCost(row: {
  id: number;
  name: string;
  category: string;
  amount: unknown;
  active: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): MonthlyFixedCostDTO {
  return {
    id: row.id,
    name: row.name,
    category: normalizeFixedCostCategory(row.category),
    amount: Number(row.amount),
    active: row.active,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET() {
  try {
    const auth = await requireApiPermission("finance:view");
    if (auth.response) return auth.response;

    try {
      const rows = await prisma.monthlyFixedCost.findMany({
        orderBy: [{ active: "desc" }, { amount: "desc" }, { name: "asc" }],
      });
      return NextResponse.json({
        fixedCosts: rows.map(serializeFixedCost),
        tableReady: true,
      });
    } catch {
      return NextResponse.json({ fixedCosts: [], tableReady: false });
    }
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível listar os custos fixos mensais."
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("finance:manage");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = monthlyFixedCostCreateSchema.parse(body);

    const created = await prisma.monthlyFixedCost.create({
      data: {
        name: data.name,
        category: data.category,
        amount: data.amount,
        active: data.active,
        notes: data.notes ?? null,
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "finance",
      entityId: created.id,
      summary: `Cadastrou custo fixo mensal "${created.name}" (R$ ${Number(created.amount).toFixed(2)}).`,
      details: { category: created.category, amount: Number(created.amount) },
      request,
    });

    return NextResponse.json(
      { fixedCost: serializeFixedCost(created) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível cadastrar o custo fixo mensal."
    );
  }
}
