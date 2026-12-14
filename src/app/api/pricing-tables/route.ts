import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { syncProductPlatformPricesBatch } from "@/lib/db-batch";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { loadSerializedProductsMap } from "@/lib/product-queries";
import { serializePricingTable } from "@/lib/serializers";
import { pricingTableSaveSchema } from "@/lib/validators";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission([
      "pricing_tables:view",
      "calculator:view",
    ]);
    if (auth.response) return auth.response;

    if (!hasPermission(auth.user.permissions, "platforms:view")) {
      return NextResponse.json(
        { error: "Você não possui permissão para visualizar plataformas." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const platformIdParam = searchParams.get("platformId");

    const where =
      platformIdParam && Number.isInteger(Number(platformIdParam))
        ? { platformId: Number(platformIdParam) }
        : {};

    const tables = await prisma.pricingTable.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        platform: {
          select: { id: true, name: true, slug: true, color: true },
        },
        shippingTable: {
          select: { id: true, name: true },
        },
        feeTable: {
          select: { id: true, name: true },
        },
        tableType: {
          select: { id: true, name: true },
        },
        pricingType: {
          select: { id: true, name: true },
        },
        createdBy: {
          select: { id: true, name: true },
        },
        _count: {
          select: { items: true },
        },
      },
    });

    return NextResponse.json({
      tables: tables.map(serializePricingTable),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível listar as tabelas de precificação salvas."
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("pricing_tables:create");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = pricingTableSaveSchema.parse(body);

    const shippingTableId = data.shippingTableId ?? null;
    const feeTableId = data.feeTableId ?? null;
    const tableTypeId = data.tableTypeId ?? null;
    const pricingTypeId = data.pricingTypeId ?? null;

    const uniqueItemsMap = new Map<number, (typeof data.items)[number]>();
    for (const item of data.items) {
      uniqueItemsMap.set(item.productId, item);
    }
    const allItems = Array.from(uniqueItemsMap.values());
    const productIds = allItems.map((i) => i.productId);

    const [
      platform,
      shippingTable,
      feeTable,
      tableType,
      pricingType,
      existingProducts,
    ] = await Promise.all([
      prisma.platform.findUnique({
        where: { id: data.platformId },
        select: { id: true },
      }),
      shippingTableId !== null
        ? prisma.shippingTable.findUnique({
            where: { id: shippingTableId },
            select: { id: true },
          })
        : Promise.resolve(null),
      feeTableId !== null
        ? prisma.feeTable.findFirst({
            where: { id: feeTableId, platformId: data.platformId },
            select: { id: true },
          })
        : Promise.resolve(null),
      tableTypeId !== null
        ? prisma.pricingTableType.findUnique({
            where: { id: tableTypeId },
            select: { id: true },
          })
        : Promise.resolve(null),
      pricingTypeId !== null
        ? prisma.pricingType.findUnique({
            where: { id: pricingTypeId },
            select: { id: true },
          })
        : Promise.resolve(null),
      productIds.length > 0
        ? prisma.product.findMany({
            where: { id: { in: productIds } },
            select: { id: true },
          })
        : Promise.resolve([]),
    ]);

    if (!platform) {
      return NextResponse.json(
        { error: "Plataforma não encontrada." },
        { status: 404 }
      );
    }
    if (shippingTableId !== null && !shippingTable) {
      return NextResponse.json(
        { error: "Tabela de frete selecionada não encontrada." },
        { status: 400 }
      );
    }
    if (feeTableId !== null && !feeTable) {
      return NextResponse.json(
        { error: "Tabela de taxas variáveis selecionada não pertence à plataforma." },
        { status: 400 }
      );
    }
    if (tableTypeId !== null && !tableType) {
      return NextResponse.json(
        { error: "Tipo de tabela selecionado não encontrado." },
        { status: 400 }
      );
    }
    if (pricingTypeId !== null && !pricingType) {
      return NextResponse.json(
        { error: "Tipo de precificação selecionado não encontrado." },
        { status: 400 }
      );
    }
    if (productIds.length > 0 && existingProducts.length !== productIds.length) {
      return NextResponse.json(
        { error: "Um ou mais produtos informados não foram encontrados." },
        { status: 400 }
      );
    }

    const productsCostMap =
      allItems.length > 0
        ? await loadSerializedProductsMap(allItems.map((i) => i.productId))
        : new Map();

    const created = await prisma.$transaction(
      async (tx) => {
        const table = await tx.pricingTable.create({
          data: {
            name: data.name,
            description: data.description ?? null,
            platformId: data.platformId,
            shippingTableId,
            feeTableId,
            tableTypeId,
            pricingTypeId,
            commissionRate: data.commissionRate,
            fixedFee: data.fixedFee,
            taxRateOnCost: data.taxRateOnCost,
            defaultFreight: data.defaultFreight,
            pricingMode: data.pricingMode,
            targetMargin: data.targetMargin,
            enableOtherAdditions: data.enableOtherAdditions,
            otherAdditionsType: data.otherAdditionsType,
            defaultOtherAdditions: data.defaultOtherAdditions,
            enableOtherDiscounts: data.enableOtherDiscounts,
            otherDiscountsType: data.otherDiscountsType,
            defaultOtherDiscounts: data.defaultOtherDiscounts,
            createdById: auth.user.id,
          },
          select: { id: true },
        });

        if (allItems.length > 0) {
          await tx.pricingTableItem.createMany({
            data: allItems.map((item) => ({
              pricingTableId: table.id,
              productId: item.productId,
              salePrice: item.salePrice,
              snapshotCostPrice:
                productsCostMap.get(item.productId)?.effectiveCostPrice ?? null,
              customFreight: item.customFreight ?? null,
              offerOptionalFreeShipping: item.offerOptionalFreeShipping,
              otherAdditions: item.otherAdditions ?? null,
              otherDiscounts: item.otherDiscounts ?? null,
            })),
          });
        }

        if (data.syncPlatformPrices) {
          await syncProductPlatformPricesBatch(tx, {
            platformId: data.platformId,
            shippingTableId,
            feeTableId,
            items: allItems,
          });
        }

        return tx.pricingTable.findUniqueOrThrow({
          where: { id: table.id },
          include: {
            platform: {
              select: { id: true, name: true, slug: true, color: true },
            },
            shippingTable: {
              select: { id: true, name: true },
            },
            feeTable: {
              select: { id: true, name: true },
            },
            tableType: {
              select: { id: true, name: true },
            },
            pricingType: {
              select: { id: true, name: true },
            },
            createdBy: {
              select: { id: true, name: true },
            },
            items: {
              orderBy: { productId: "asc" },
            },
            _count: {
              select: { items: true },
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
      entity: "pricing_table",
      entityId: created.id,
      summary: `Criou tabela de precificação "${created.name}" (${created._count.items} produto(s)).`,
      details: { platformName: created.platform.name, itemCount: created._count.items },
      request,
    });

    return NextResponse.json(
      { table: serializePricingTable(created) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível salvar a tabela de precificação."
    );
  }
}
