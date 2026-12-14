import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { getFeePresetById } from "@/lib/fee-presets";
import { prisma } from "@/lib/prisma";
import { serializeFeeTable } from "@/lib/serializers";
import { feeTablePresetSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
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
    const { presetId } = feeTablePresetSchema.parse(body);
    const preset = getFeePresetById(presetId);

    if (!preset) {
      return NextResponse.json(
        { error: "Modelo de taxas não encontrado." },
        { status: 404 }
      );
    }

    const existingSamePrefix = await prisma.feeTable.findMany({
      where: {
        platformId,
        slug: { startsWith: preset.slug },
      },
      select: { slug: true },
    });

    const usedSlugs = new Set(existingSamePrefix.map((t) => t.slug));
    let resolvedSlug = preset.slug;
    let resolvedName = preset.name;
    let suffix = 2;
    while (usedSlugs.has(resolvedSlug)) {
      resolvedSlug = `${preset.slug}-${suffix}`;
      resolvedName = `${preset.name} (${suffix})`;
      suffix += 1;
    }

    const created = await prisma.feeTable.create({
      data: {
        platformId,
        name: resolvedName,
        slug: resolvedSlug,
        description: preset.description,
        sellerType: preset.sellerType,
        extraPercentRate: preset.extraPercentRate,
        extraPercentMaxCap: preset.extraPercentMaxCap,
        fixedFeeHalfPriceBelow: preset.fixedFeeHalfPriceBelow,
        active: true,
        rules: {
          create: preset.rules.map((rule) => ({
            priceMin: rule.priceMin,
            priceMax: rule.priceMax,
            commissionRate: rule.commissionRate,
            fixedFee: rule.fixedFee,
          })),
        },
      },
      include: {
        rules: {
          orderBy: { priceMin: "asc" },
        },
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "fee_table",
      entityId: created.id,
      summary: `Importou modelo "${created.name}" na plataforma ${platform.name} (${created.rules.length} faixas).`,
      details: { platformId, presetId },
      request,
    });

    return NextResponse.json(
      { table: serializeFeeTable(created) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar o modelo de taxas variáveis."
    );
  }
}
