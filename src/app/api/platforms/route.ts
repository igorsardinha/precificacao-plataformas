import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializePlatform } from "@/lib/serializers";
import { platformSchema, slugify } from "@/lib/validators";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("platforms:view");
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() ?? "";
    const activeParam = searchParams.get("active");

    const where: Prisma.PlatformWhereInput = {};
    if (query) {
      where.OR = [
        { name: { contains: query, mode: "insensitive" } },
        { slug: { contains: query, mode: "insensitive" } },
      ];
    }

    if (activeParam === "true") {
      where.active = true;
    } else if (activeParam === "false") {
      where.active = false;
    }

    const platforms = await prisma.platform.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: {
        _count: {
          select: { shippingTables: true },
        },
      },
    });

    return NextResponse.json({
      platforms: platforms.map(serializePlatform),
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível listar as plataformas.");
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("platforms:create");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = platformSchema.parse(body);
    const resolvedSlug = data.slug || slugify(data.name);

    if (!resolvedSlug) {
      return NextResponse.json(
        { error: "Não foi possível gerar um slug válido para a plataforma." },
        { status: 400 }
      );
    }

    const platform = await prisma.platform.create({
      data: {
        name: data.name,
        slug: resolvedSlug,
        color: data.color,
        logoDataUrl: data.logoDataUrl ?? null,
        commissionRate: data.commissionRate,
        fixedFee: data.fixedFee,
        notes: data.notes,
        active: data.active,
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "platform",
      entityId: platform.id,
      summary: `Cadastrou plataforma ${platform.name} (comissão ${Number(platform.commissionRate)}%).`,
      details: { slug: platform.slug, commissionRate: Number(platform.commissionRate), fixedFee: Number(platform.fixedFee) },
      request,
    });

    return NextResponse.json(
      { platform: serializePlatform(platform) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível cadastrar a plataforma.");
  }
}
