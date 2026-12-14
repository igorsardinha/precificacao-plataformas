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

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function GET(_request: Request, context: RouteContext) {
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

    const { id } = await context.params;
    const tableId = parsePositiveInt(id);
    if (!tableId) {
      return NextResponse.json(
        { error: "ID da tabela de precificação inválido." },
        { status: 400 }
      );
    }

    const table = await prisma.pricingTable.findUnique({
      where: { id: tableId },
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

    if (!table) {
      return NextResponse.json(
        { error: "Tabela de precificação não encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json({ table: serializePricingTable(table) });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar a tabela de precificação."
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("pricing_tables:edit");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const tableId = parsePositiveInt(id);
    if (!tableId) {
      return NextResponse.json(
        { error: "ID da tabela de precificação inválido." },
        { status: 400 }
      );
    }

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
      existing,
      platform,
      shippingTable,
      feeTable,
      tableType,
      pricingType,
      existingProducts,
    ] = await Promise.all([
      prisma.pricingTable.findUnique({
        where: { id: tableId },
        select: { id: true },
      }),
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

    if (!existing) {
      return NextResponse.json(
        { error: "Tabela de precificação não encontrada." },
        { status: 404 }
      );
    }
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

    const updated = await prisma.$transaction(
      async (tx) => {
        await tx.pricingTable.update({
          where: { id: tableId },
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
          },
        });

        await tx.pricingTableItem.deleteMany({
          where: { pricingTableId: tableId },
        });

        if (allItems.length > 0) {
          await tx.pricingTableItem.createMany({
            data: allItems.map((item) => ({
              pricingTableId: tableId,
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
          where: { id: tableId },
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
      action: "UPDATE",
      entity: "pricing_table",
      entityId: updated.id,
      summary: `Atualizou tabela de precificação "${updated.name}" (${updated._count.items} produto(s)).`,
      details: { platformName: updated.platform.name, itemCount: updated._count.items },
      request,
    });

    return NextResponse.json({ table: serializePricingTable(updated) });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível atualizar a tabela de precificação."
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("pricing_tables:delete");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const tableId = parsePositiveInt(id);
    if (!tableId) {
      return NextResponse.json(
        { error: "ID da tabela de precificação inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.pricingTable.findUnique({
      where: { id: tableId },
      select: { id: true, name: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Tabela de precificação não encontrada." },
        { status: 404 }
      );
    }

    await prisma.pricingTable.delete({
      where: { id: tableId },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "pricing_table",
      entityId: existing.id,
      summary: `Excluiu tabela de precificação "${existing.name}".`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível excluir a tabela de precificação."
    );
  }
}
