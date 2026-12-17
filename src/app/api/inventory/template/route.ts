import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import {
  buildInventoryTemplateCsv,
  buildInventoryTemplateXlsx,
  type InventoryTemplateSampleRow,
} from "@/lib/inventory-import";
import { ensureDefaultWarehouse } from "@/lib/inventory-server";
import { prisma } from "@/lib/prisma";
import { getSystemParameters } from "@/lib/system-parameters";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission([
      "inventory:view",
      "inventory:manage",
      "inventory:import",
    ]);
    if (auth.response) return auth.response;

    const sysParams = await getSystemParameters();
    if (!sysParams.enableInventoryManagement) {
      return NextResponse.json(
        {
          error:
            "A Gestão de Estoque está desativada nos Parâmetros do Sistema.",
        },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";

    const defaultWarehouse = await ensureDefaultWarehouse();
    const products = await prisma.product.findMany({
      where: { isKit: false },
      orderBy: { id: "asc" },
      take: 5,
      select: {
        sku: true,
        costPrice: true,
        stockBalances: {
          where: { warehouseId: defaultWarehouse.id },
          take: 1,
          select: {
            quantityOnHand: true,
            minStock: true,
            safetyBuffer: true,
            averageCost: true,
          },
        },
      },
    });

    const sampleRows: InventoryTemplateSampleRow[] =
      products.length > 0
        ? products.map((p, idx) => {
            const bal = p.stockBalances[0];
            return {
              sku: p.sku,
              quantity: bal ? bal.quantityOnHand : 20 + idx * 5,
              warehouse: defaultWarehouse.name,
              minStock: bal ? bal.minStock : 5,
              safetyBuffer: bal ? bal.safetyBuffer : 1,
              unitCost: bal?.averageCost
                ? Number(bal.averageCost)
                : Number(p.costPrice),
              notes: "Contagem inicial de estoque",
            };
          })
        : [
            {
              sku: "SKU-001",
              quantity: 50,
              warehouse: defaultWarehouse.name,
              minStock: 10,
              safetyBuffer: 2,
              unitCost: 24.9,
              notes: "Inventário inicial",
            },
            {
              sku: "SKU-002",
              quantity: 30,
              warehouse: defaultWarehouse.name,
              minStock: 5,
              safetyBuffer: 1,
              unitCost: 39.5,
              notes: "Lote principal",
            },
          ];

    if (format === "csv") {
      const csv = buildInventoryTemplateCsv(sampleRows);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="modelo-estoque.csv"',
        },
      });
    }

    const xlsxBuffer = await buildInventoryTemplateXlsx(sampleRows);
    return new NextResponse(new Uint8Array(xlsxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="modelo-estoque.xlsx"',
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível gerar o modelo de planilha de estoque."
    );
  }
}
