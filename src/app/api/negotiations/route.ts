import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { recordPriceCostHistoryEntries } from "@/lib/price-history-server";
import { prisma } from "@/lib/prisma";
import { serializeSpecialNegotiation } from "@/lib/serializers";
import { specialNegotiationCreateSchema } from "@/lib/validators";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("negotiations:view");
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() ?? "";
    const activeParam = searchParams.get("active");

    const where: Prisma.SpecialNegotiationWhereInput = {};
    if (query) {
      where.OR = [
        { supplier: { contains: query, mode: "insensitive" } },
        { product: { sku: { contains: query, mode: "insensitive" } } },
        { product: { ean: { contains: query, mode: "insensitive" } } },
        { product: { name: { contains: query, mode: "insensitive" } } },
      ];
    }

    if (activeParam === "true") {
      where.active = true;
    } else if (activeParam === "false") {
      where.active = false;
    }

    const negotiations = await prisma.specialNegotiation.findMany({
      where,
      orderBy: [{ active: "desc" }, { updatedAt: "desc" }],
      include: {
        product: {
          select: { id: true, sku: true, ean: true, name: true, costPrice: true },
        },
      },
    });

    return NextResponse.json({
      negotiations: negotiations.map(serializeSpecialNegotiation),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível listar as condições comerciais."
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("negotiations:create");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = specialNegotiationCreateSchema.parse(body);

    const product = await prisma.product.findUnique({
      where: { id: data.productId },
      select: { id: true },
    });

    if (!product) {
      return NextResponse.json(
        { error: "Produto não encontrado." },
        { status: 404 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      if (data.active && data.deactivatePrevious) {
        await tx.specialNegotiation.updateMany({
          where: { productId: data.productId, active: true },
          data: { active: false },
        });
      }

      return tx.specialNegotiation.create({
        data: {
          productId: data.productId,
          purchasePrice: data.purchasePrice,
          supplier: data.supplier,
          notes: data.notes,
          validFrom: data.validFrom,
          validUntil: data.validUntil,
          active: data.active,
          source: "manual",
        },
        include: {
          product: {
            select: { id: true, sku: true, ean: true, name: true, costPrice: true },
          },
        },
      });
    });

    await recordPriceCostHistoryEntries([
      {
        productId: created.productId,
        eventType: "negotiation",
        previousValue:
          created.product.costPrice !== undefined
            ? Number(created.product.costPrice)
            : null,
        newValue: Number(created.purchasePrice),
        source: "negotiation",
        notes: created.supplier ?? null,
        userId: auth.user.id,
        userName: auth.user.name,
      },
    ]);

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "negotiation",
      entityId: created.id,
      summary: `Cadastrou condição comercial para ${created.product.sku} (R$ ${Number(created.purchasePrice).toFixed(2)}).`,
      details: { sku: created.product.sku, purchasePrice: Number(created.purchasePrice), active: created.active },
      request,
    });

    return NextResponse.json(
      { negotiation: serializeSpecialNegotiation(created) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível cadastrar a condição comercial."
    );
  }
}
