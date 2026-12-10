import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";
import { productSchema } from "@/lib/validators";

const PRODUCT_INCLUDE = {
  specialNegotiations: {
    where: { active: true },
    orderBy: { updatedAt: "desc" as const },
    select: {
      purchasePrice: true,
      active: true,
      validFrom: true,
      validUntil: true,
    },
  },
  kitItems: {
    orderBy: { id: "asc" as const },
    include: {
      componentProduct: {
        include: {
          specialNegotiations: {
            where: { active: true },
            orderBy: { updatedAt: "desc" as const },
            select: {
              purchasePrice: true,
              active: true,
              validFrom: true,
              validUntil: true,
            },
          },
        },
      },
    },
  },
  _count: {
    select: { includedInKits: true },
  },
};

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("products:view");
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() ?? "";
    const typeParam = searchParams.get("type");

    const where: Prisma.ProductWhereInput = {};
    if (query) {
      const numericId = Number(query);
      const orConditions: Prisma.ProductWhereInput[] = [
        { sku: { contains: query, mode: "insensitive" } },
        { ean: { contains: query, mode: "insensitive" } },
        { name: { contains: query, mode: "insensitive" } },
      ];
      if (Number.isInteger(numericId) && numericId > 0) {
        orConditions.push({ id: numericId });
      }
      where.OR = orConditions;
    }

    if (typeParam === "kit") {
      where.isKit = true;
    } else if (typeParam === "simple") {
      where.isKit = false;
    }

    const products = await prisma.product.findMany({
      where,
      orderBy: { id: "desc" },
      include: PRODUCT_INCLUDE,
    });

    return NextResponse.json({
      products: products.map(serializeProduct),
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível listar os produtos.");
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("products:create");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = productSchema.parse(body);

    if (data.isKit) {
      const componentIds = data.kitItems.map((item) => item.componentProductId);
      const components = await prisma.product.findMany({
        where: { id: { in: componentIds } },
        select: { id: true, isKit: true, sku: true },
      });

      if (components.length !== componentIds.length) {
        return NextResponse.json(
          { error: "Um ou mais produtos componentes não foram encontrados." },
          { status: 400 }
        );
      }

      const nestedKit = components.find((c) => c.isKit);
      if (nestedKit) {
        return NextResponse.json(
          {
            error: `O item ${nestedKit.sku} já é um kit. Não é permitido aninhar kit dentro de kit.`,
          },
          { status: 400 }
        );
      }
    }

    const product = await prisma.product.create({
      data: {
        sku: data.sku,
        ean: data.ean ?? null,
        name: data.name,
        weight: data.weight,
        width: data.width ?? null,
        length: data.length ?? null,
        height: data.height ?? null,
        costPrice: data.costPrice,
        isKit: data.isKit,
        kitItems: data.isKit
          ? {
              create: data.kitItems.map((item) => ({
                componentProductId: item.componentProductId,
                quantity: item.quantity,
              })),
            }
          : undefined,
      },
      include: PRODUCT_INCLUDE,
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "product",
      entityId: product.id,
      summary: `Cadastrou ${product.isKit ? "kit" : "produto"} ${product.sku} (${product.name}).`,
      details: { sku: product.sku, isKit: product.isKit, costPrice: Number(product.costPrice) },
      request,
    });

    return NextResponse.json(
      { product: serializeProduct(product) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível cadastrar o produto.");
  }
}
