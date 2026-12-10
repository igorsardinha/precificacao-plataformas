import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import {
  buildNegotiationTemplateCsv,
  buildNegotiationTemplateXlsx,
} from "@/lib/negotiation-import";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission([
      "negotiations:view",
      "negotiations:import",
    ]);
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";

    const products = await prisma.product.findMany({
      orderBy: { id: "asc" },
      take: 3,
      select: { sku: true, name: true },
    });

    const sampleRows =
      products.length > 0
        ? products.map((p, idx) => ({
            sku: p.sku,
            purchasePrice: Number((19.9 + idx * 12.5).toFixed(2)),
            supplier: "Fornecedor Exemplo",
            notes: `Condição comercial - ${p.name}`,
          }))
        : [
            {
              sku: "SKU-001",
              purchasePrice: 24.9,
              supplier: "Distribuidora Alfa",
              notes: "Lote promocional",
            },
            {
              sku: "SKU-002",
              purchasePrice: 38.5,
              supplier: "Distribuidora Beta",
              notes: "Acordo mensal",
            },
          ];

    if (format === "csv") {
      const csv = buildNegotiationTemplateCsv(sampleRows);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="modelo-condicoes-comerciais.csv"',
        },
      });
    }

    const xlsxBuffer = await buildNegotiationTemplateXlsx(sampleRows);
    return new NextResponse(new Uint8Array(xlsxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="modelo-condicoes-comerciais.xlsx"',
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível gerar o modelo de planilha."
    );
  }
}
