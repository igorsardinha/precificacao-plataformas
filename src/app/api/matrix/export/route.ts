import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";

const matrixExportSchema = z.object({
  platforms: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
    })
  ),
  rows: z.array(
    z.object({
      sku: z.string(),
      ean: z.string().nullable().optional(),
      name: z.string(),
      brand: z.string().nullable().optional(),
      category: z.string().nullable().optional(),
      effectiveCostPrice: z.number(),
      competitorPrice: z.number().nullable().optional(),
      minMarginPercent: z.number().nullable().optional(),
      cells: z.record(
        z.string(),
        z.object({
          priced: z.boolean(),
          salePrice: z.number(),
          netProfit: z.number(),
          profitMarginPercent: z.number(),
        })
      ),
    })
  ),
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission(["calculator:export", "reports:export"]);
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = matrixExportSchema.parse(body);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Matriz Comparativa");

    const columns: Array<{ header: string; key: string; width: number }> = [
      { header: "SKU", key: "sku", width: 18 },
      { header: "EAN", key: "ean", width: 16 },
      { header: "Produto", key: "name", width: 34 },
      { header: "Marca", key: "brand", width: 16 },
      { header: "Categoria", key: "category", width: 18 },
      { header: "Custo Efetivo", key: "effectiveCostPrice", width: 15 },
      { header: "Concorrente", key: "competitorPrice", width: 14 },
      { header: "Margem Mín. %", key: "minMarginPercent", width: 14 },
    ];

    for (const plat of data.platforms) {
      columns.push(
        { header: `${plat.name} - Venda`, key: `p_${plat.id}_sale`, width: 15 },
        { header: `${plat.name} - Lucro Líq.`, key: `p_${plat.id}_net`, width: 16 },
        { header: `${plat.name} - % Margem`, key: `p_${plat.id}_margin`, width: 15 }
      );
    }

    sheet.columns = columns;
    sheet.getRow(1).font = { bold: true };
    sheet.getColumn("sku").numFmt = "@";
    sheet.getColumn("ean").numFmt = "@";

    const currencyFormat = 'R$ #,##0.00;[Red]-R$ #,##0.00;"-"';
    sheet.getColumn("effectiveCostPrice").numFmt = currencyFormat;
    sheet.getColumn("competitorPrice").numFmt = currencyFormat;
    sheet.getColumn("minMarginPercent").numFmt = "0.00%";

    for (const plat of data.platforms) {
      sheet.getColumn(`p_${plat.id}_sale`).numFmt = currencyFormat;
      sheet.getColumn(`p_${plat.id}_net`).numFmt = currencyFormat;
      sheet.getColumn(`p_${plat.id}_margin`).numFmt = "0.00%";
    }

    for (const row of data.rows) {
      const record: Record<string, unknown> = {
        sku: row.sku,
        ean: row.ean ?? "",
        name: row.name,
        brand: row.brand ?? "",
        category: row.category ?? "",
        effectiveCostPrice: row.effectiveCostPrice,
        competitorPrice: row.competitorPrice ?? null,
        minMarginPercent:
          row.minMarginPercent !== null && row.minMarginPercent !== undefined
            ? row.minMarginPercent / 100
            : null,
      };

      for (const plat of data.platforms) {
        const cell = row.cells[String(plat.id)];
        if (cell && cell.priced) {
          record[`p_${plat.id}_sale`] = cell.salePrice;
          record[`p_${plat.id}_net`] = cell.netProfit;
          record[`p_${plat.id}_margin`] = cell.profitMarginPercent / 100;
        } else {
          record[`p_${plat.id}_sale`] = null;
          record[`p_${plat.id}_net`] = null;
          record[`p_${plat.id}_margin`] = null;
        }
      }

      sheet.addRow(record);
    }

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="matriz-comparativa-plataformas.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível exportar a matriz comparativa."
    );
  }
}
