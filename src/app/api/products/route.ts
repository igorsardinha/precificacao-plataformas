import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { recordPriceCostHistoryEntries } from "@/lib/price-history-server";
import { prisma } from "@/lib/prisma";
import { PRODUCT_FULL_INCLUDE } from "@/lib/product-queries";
import { serializeProduct } from "@/lib/serializers";
import { productSchema } from "@/lib/validators";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("products:view");
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() ?? "";
    const typeParam = searchParams.get("type");
    const brandParam = searchParams.get("brand")?.trim() ?? "";
    const categoryParam = searchParams.get("category")?.trim() ?? "";
    const supplierParam = searchParams.get("supplier")?.trim() ?? "";
    const rawPage = searchParams.get("page");
    const rawPageSize = searchParams.get("pageSize");

    const where: Prisma.ProductWhereInput = {};
    if (query) {
      const numericId = Number(query);
      const orConditions: Prisma.ProductWhereInput[] = [
        { sku: { contains: query, mode: "insensitive" } },
        { ean: { contains: query, mode: "insensitive" } },
        { name: { contains: query, mode: "insensitive" } },
        { brand: { contains: query, mode: "insensitive" } },
        { category: { contains: query, mode: "insensitive" } },
        { supplier: { contains: query, mode: "insensitive" } },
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

    if (brandParam && brandParam !== "all") {
      where.brand = brandParam;
    }
    if (categoryParam && categoryParam !== "all") {
      where.category = categoryParam;
    }
    if (supplierParam && supplierParam !== "all") {
      where.supplier = supplierParam;
    }

    const usePagination = rawPage !== null || rawPageSize !== null;
    const pageNum = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);
    const pageSizeNum = Math.min(
      200,
      Math.max(1, Number.parseInt(rawPageSize ?? "50", 10) || 50)
    );

    const [products, total, brandRows, categoryRows, supplierRows] =
      await Promise.all([
        prisma.product.findMany({
          where,
          orderBy: { id: "desc" },
          include: PRODUCT_FULL_INCLUDE,
          ...(usePagination
            ? {
                skip: (pageNum - 1) * pageSizeNum,
                take: pageSizeNum,
              }
            : {}),
        }),
        prisma.product.count({ where }),
        prisma.product.findMany({
          where: { brand: { not: null } },
          distinct: ["brand"],
          select: { brand: true },
          orderBy: { brand: "asc" },
        }),
        prisma.product.findMany({
          where: { category: { not: null } },
          distinct: ["category"],
          select: { category: true },
          orderBy: { category: "asc" },
        }),
        prisma.product.findMany({
          where: { supplier: { not: null } },
          distinct: ["supplier"],
          select: { supplier: true },
          orderBy: { supplier: "asc" },
        }),
      ]);

    return NextResponse.json({
      products: products.map(serializeProduct),
      total,
      page: usePagination ? pageNum : 1,
      pageSize: usePagination ? pageSizeNum : products.length,
      facets: {
        brands: brandRows
          .map((r) => r.brand)
          .filter((v): v is string => Boolean(v)),
        categories: categoryRows
          .map((r) => r.category)
          .filter((v): v is string => Boolean(v)),
        suppliers: supplierRows
          .map((r) => r.supplier)
          .filter((v): v is string => Boolean(v)),
      },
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
        brand: data.brand ?? null,
        category: data.category ?? null,
        supplier: data.supplier ?? null,
        weight: data.weight,
        width: data.width ?? null,
        length: data.length ?? null,
        height: data.height ?? null,
        costPrice: data.costPrice,
        competitorPrice: data.competitorPrice ?? null,
        minMarginPercent: data.minMarginPercent ?? null,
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
      include: PRODUCT_FULL_INCLUDE,
    });

    if (Number(product.costPrice) > 0) {
      await recordPriceCostHistoryEntries([
        {
          productId: product.id,
          eventType: "cost_base",
          previousValue: null,
          newValue: Number(product.costPrice),
          source: "manual",
          userId: auth.user.id,
          userName: auth.user.name,
        },
      ]);
    }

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
