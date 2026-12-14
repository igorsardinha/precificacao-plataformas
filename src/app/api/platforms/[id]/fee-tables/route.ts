import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeFeeTable } from "@/lib/serializers";
import { feeTableCreateSchema, slugify } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("platforms:view");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const platformId = parsePositiveInt(id);
    if (!platformId) {
      return NextResponse.json(
        { error: "ID de plataforma inválido." },
        { status: 400 }
      );
    }

    const platform = await prisma.platform.findUnique({
      where: { id: platformId },
      select: { id: true },
    });

    if (!platform) {
      return NextResponse.json(
        { error: "Plataforma não encontrada." },
        { status: 404 }
      );
    }

    const tables = await prisma.feeTable.findMany({
      where: { platformId },
      orderBy: [{ active: "desc" }, { id: "asc" }],
      include: {
        rules: {
          orderBy: { priceMin: "asc" },
        },
      },
    });

    return NextResponse.json({
      tables: tables.map(serializeFeeTable),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível listar as tabelas de taxas variáveis."
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("platforms:edit");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const platformId = parsePositiveInt(id);
    if (!platformId) {
      return NextResponse.json(
        { error: "ID de plataforma inválido." },
        { status: 400 }
      );
    }

    const platform = await prisma.platform.findUnique({
      where: { id: platformId },
      select: { id: true, name: true },
    });

    if (!platform) {
      return NextResponse.json(
        { error: "Plataforma não encontrada." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = feeTableCreateSchema.parse(body);
    const resolvedSlug = data.slug || slugify(data.name);

    if (!resolvedSlug) {
      return NextResponse.json(
        { error: "Não foi possível gerar um identificador válido para a tabela." },
        { status: 400 }
      );
    }

    const created = await prisma.feeTable.create({
      data: {
        platformId,
        name: data.name,
        slug: resolvedSlug,
        description: data.description,
        sellerType: data.sellerType,
        extraPercentRate: data.extraPercentRate,
        extraPercentMaxCap: data.extraPercentMaxCap,
        fixedFeeHalfPriceBelow: data.fixedFeeHalfPriceBelow,
        active: data.active,
      },
      include: { rules: true },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "fee_table",
      entityId: created.id,
      summary: `Criou tabela de taxas "${created.name}" na plataforma ${platform.name}.`,
      details: { platformId, slug: created.slug },
      request,
    });

    return NextResponse.json(
      { table: serializeFeeTable(created) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível criar a tabela de taxas variáveis."
    );
  }
}
