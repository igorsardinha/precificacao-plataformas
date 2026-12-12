import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeShippingTable } from "@/lib/serializers";
import { shippingTableCreateSchema, slugify } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("shipping:view");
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

    const tables = await prisma.shippingTable.findMany({
      where: { platformId },
      orderBy: [{ active: "desc" }, { id: "asc" }],
      include: {
        rules: {
          orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }],
        },
      },
    });

    return NextResponse.json({
      tables: tables.map(serializeShippingTable),
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível listar as tabelas de frete.");
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("shipping:manage");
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

    const body = await request.json();
    const data = shippingTableCreateSchema.parse(body);
    const resolvedSlug = data.slug || slugify(data.name);

    if (!resolvedSlug) {
      return NextResponse.json(
        { error: "Não foi possível gerar um identificador válido para a tabela." },
        { status: 400 }
      );
    }

    const created = await prisma.shippingTable.create({
      data: {
        platformId,
        name: data.name,
        slug: resolvedSlug,
        description: data.description,
        reputationLevel: data.reputationLevel,
        shippingType: data.shippingType,
        capHalfPriceBelow: data.capHalfPriceBelow,
        minCost: data.minCost,
        freeShippingMandatoryFrom: data.freeShippingMandatoryFrom,
        volumetricMode: data.volumetricMode,
        volumetricDivisor: data.volumetricDivisor,
        active: data.active,
      },
      include: { rules: true },
    });

    return NextResponse.json(
      { table: serializeShippingTable(created) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível criar a tabela de frete.");
  }
}
