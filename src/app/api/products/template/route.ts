import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  buildProductTemplateCsv,
  buildProductTemplateXlsx,
  type ProductTemplateSampleRow,
} from "@/lib/product-import";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission(["products:view", "products:import"]);
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";

    const products = await prisma.product.findMany({
      orderBy: { id: "asc" },
      take: 3,
      select: {
        sku: true,
        ean: true,
        name: true,
        costPrice: true,
        weight: true,
        width: true,
        length: true,
        height: true,
      },
    });

    const sampleRows: ProductTemplateSampleRow[] =
      products.length > 0
        ? products.map((p) => ({
            sku: p.sku,
            ean: p.ean ?? "",
            name: p.name,
            costPrice: Number(p.costPrice),
            weight: Number(p.weight),
            width: p.width !== null ? Number(p.width) : null,
            length: p.length !== null ? Number(p.length) : null,
            height: p.height !== null ? Number(p.height) : null,
          }))
        : [
            {
              sku: "SKU-EXEMPLO-01",
              ean: "7891000000100",
              name: "Produto Exemplo Compacto",
              costPrice: 35.0,
              weight: 0.25,
              width: 12,
              length: 16,
              height: 6,
            },
            {
              sku: "SKU-EXEMPLO-02",
              ean: "7891000000209",
              name: "Produto Exemplo Médio",
              costPrice: 54.9,
              weight: 0.85,
              width: 20,
              length: 25,
              height: 12,
            },
          ];

    if (format === "csv") {
      const csv = buildProductTemplateCsv(sampleRows);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="modelo-produtos.csv"',
        },
      });
    }

    const xlsxBuffer = await buildProductTemplateXlsx(sampleRows);
    return new NextResponse(new Uint8Array(xlsxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="modelo-produtos.xlsx"',
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível gerar o modelo de planilha de produtos."
    );
  }
}
