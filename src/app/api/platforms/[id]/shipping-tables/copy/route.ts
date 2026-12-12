import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeShippingTable } from "@/lib/serializers";
import { shippingTableCopySchema, slugify } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("shipping:manage");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const targetPlatformId = parsePositiveInt(id);
    if (!targetPlatformId) {
      return NextResponse.json(
        { error: "ID de plataforma inválido." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const data = shippingTableCopySchema.parse(body);

    const [targetPlatform, sourceTable, existingSlugs] = await Promise.all([
      prisma.platform.findUnique({
        where: { id: targetPlatformId },
        select: { id: true, name: true },
      }),
      prisma.shippingTable.findUnique({
        where: { id: data.sourceTableId },
        include: {
          rules: {
            orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }],
          },
        },
      }),
      prisma.shippingTable.findMany({
        where: { platformId: targetPlatformId },
        select: { slug: true },
      }),
    ]);

    if (!targetPlatform) {
      return NextResponse.json(
        { error: "Plataforma de destino não encontrada." },
        { status: 404 }
      );
    }

    if (!sourceTable) {
      return NextResponse.json(
        { error: "Tabela de frete de origem não encontrada." },
        { status: 404 }
      );
    }

    const targetName = data.name?.trim() || sourceTable.name;
    const baseSlug = slugify(targetName) || sourceTable.slug || "tabela-frete";
    const usedSlugSet = new Set(existingSlugs.map((item) => item.slug));

    let uniqueSlug = baseSlug;
    let suffix = 2;
    while (usedSlugSet.has(uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const created = await prisma.$transaction(
      async (tx) => {
        const table = await tx.shippingTable.create({
          data: {
            platformId: targetPlatformId,
            name: targetName,
            slug: uniqueSlug,
            description: sourceTable.description,
            reputationLevel: sourceTable.reputationLevel,
            shippingType: sourceTable.shippingType,
            capHalfPriceBelow: sourceTable.capHalfPriceBelow,
            minCost: sourceTable.minCost,
            freeShippingMandatoryFrom: sourceTable.freeShippingMandatoryFrom,
            volumetricMode: sourceTable.volumetricMode,
            volumetricDivisor: sourceTable.volumetricDivisor,
            active: data.active,
          },
          select: { id: true },
        });

        if (sourceTable.rules.length > 0) {
          await tx.shippingCostRule.createMany({
            data: sourceTable.rules.map((rule) => ({
              tableId: table.id,
              weightMinKg: rule.weightMinKg,
              weightMaxKg: rule.weightMaxKg,
              priceMin: rule.priceMin,
              priceMax: rule.priceMax,
              cost: rule.cost,
            })),
          });
        }

        return tx.shippingTable.findUniqueOrThrow({
          where: { id: table.id },
          include: {
            rules: {
              orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }],
            },
          },
        });
      },
      { timeout: 30000 }
    );

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "shipping_table",
      entityId: created.id,
      summary: `Copiou tabela de frete "${created.name}" (${created.rules.length} faixas).`,
      details: { targetPlatformId, rulesCount: created.rules.length },
      request,
    });

    return NextResponse.json(
      { table: serializeShippingTable(created) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível copiar a tabela de frete.");
  }
}
