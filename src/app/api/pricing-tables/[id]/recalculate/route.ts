import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { syncProductPlatformPricesBatch } from "@/lib/db-batch";
import type { PlatformWithShippingDTO } from "@/lib/manager-reports";
import {
  evaluatePricingTableStaleness,
  recalculatePricingTableItems,
} from "@/lib/pricing-table-health";
import { prisma } from "@/lib/prisma";
import { loadSerializedProductsMap } from "@/lib/product-queries";
import {
  serializeFeeTable,
  serializePlatform,
  serializePricingTable,
  serializeShippingTable,
} from "@/lib/serializers";
import { getSystemParameters } from "@/lib/system-parameters";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePositiveInt(raw: string): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function POST(request: Request, context: RouteContext) {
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

    const tableRaw = await prisma.pricingTable.findUnique({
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

    if (!tableRaw) {
      return NextResponse.json(
        { error: "Tabela de precificação não encontrada." },
        { status: 404 }
      );
    }

    const tableDto = serializePricingTable(tableRaw);
    const productIds = tableDto.items.map((item) => item.productId);

    const [productsMap, platformsRaw, sysParams] = await Promise.all([
      productIds.length > 0
        ? loadSerializedProductsMap(productIds)
        : Promise.resolve(new Map()),
      prisma.platform.findMany({
        include: {
          shippingTables: {
            where: { active: true },
            orderBy: { id: "asc" },
            include: {
              rules: {
                orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }],
              },
            },
          },
          feeTables: {
            where: { active: true },
            orderBy: { id: "asc" },
            include: {
              rules: {
                orderBy: { priceMin: "asc" },
              },
            },
          },
        },
      }),
      getSystemParameters(),
    ]);

    const volumetricConfig = {
      useVolumetricWeight: sysParams.useVolumetricWeight,
      volumetricDivisor: sysParams.volumetricDivisor,
    };
    const freeShippingOverrides = {
      mandatoryThreshold: sysParams.freeShippingMandatoryThreshold,
      minCost: sysParams.freeShippingMinCost,
    };

    const platformsMap = new Map<number, PlatformWithShippingDTO>();
    for (const p of platformsRaw) {
      platformsMap.set(p.id, {
        ...serializePlatform(p),
        shippingTables: p.shippingTables.map(serializeShippingTable),
        feeTables: p.feeTables.map(serializeFeeTable),
      });
    }

    const recalculatedItems = recalculatePricingTableItems({
      table: tableDto,
      productsById: productsMap,
      platformsWithShipping: platformsMap,
      volumetricConfig,
      roundingMode: sysParams.priceRoundingMode,
      taxBaseMode: sysParams.taxBaseMode,
      freeShippingOverrides,
    });

    const updatedPriceCount = recalculatedItems.filter(
      (item) => item.priceChanged
    ).length;

    const updatedTableRaw = await prisma.$transaction(
      async (tx) => {
        await tx.pricingTableItem.deleteMany({
          where: { pricingTableId: tableId },
        });

        if (recalculatedItems.length > 0) {
          await tx.pricingTableItem.createMany({
            data: recalculatedItems.map((item) => ({
              pricingTableId: tableId,
              productId: item.productId,
              salePrice: item.salePrice,
              snapshotCostPrice: item.snapshotCostPrice,
              customFreight: item.customFreight,
              offerOptionalFreeShipping: item.offerOptionalFreeShipping,
              otherAdditions: item.otherAdditions,
              otherDiscounts: item.otherDiscounts,
            })),
          });

          await syncProductPlatformPricesBatch(tx, {
            platformId: tableDto.platformId,
            shippingTableId: tableDto.shippingTableId,
            feeTableId: tableDto.feeTableId ?? null,
            items: recalculatedItems.map((item) => ({
              productId: item.productId,
              salePrice: item.salePrice,
              customFreight: item.customFreight,
              offerOptionalFreeShipping: item.offerOptionalFreeShipping,
            })),
          });
        }

        return tx.pricingTable.update({
          where: { id: tableId },
          data: { updatedAt: new Date() },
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

    const updatedTable = serializePricingTable(updatedTableRaw);
    const staleness = evaluatePricingTableStaleness(
      updatedTable,
      productsMap,
      platformsMap,
      volumetricConfig,
      sysParams.taxBaseMode,
      freeShippingOverrides
    );

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "pricing_table",
      entityId: updatedTable.id,
      summary: `Recalculou tabela "${updatedTable.name}" em 1 clique (${updatedPriceCount} preço(s) ajustado(s) de ${recalculatedItems.length} item(ns)).`,
      details: {
        recalculatedCount: recalculatedItems.length,
        updatedPriceCount,
      },
      request,
    });

    return NextResponse.json({
      table: updatedTable,
      staleness,
      recalculatedCount: recalculatedItems.length,
      updatedPriceCount,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível recalcular a tabela de precificação."
    );
  }
}
