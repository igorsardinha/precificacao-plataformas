import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { slugify } from "@/lib/validators";

const exportRequestSchema = z.object({
  platformName: z.string().trim().min(1).max(100),
  includeOtherAdditions: z.boolean().default(false),
  includeOtherDiscounts: z.boolean().default(false),
  rows: z.array(
    z.object({
      sku: z.string(),
      name: z.string(),
      costPrice: z.number(),
      salePrice: z.number(),
      feeValue: z.number(),
      freightValue: z.number(),
      otherAdditionsValue: z.number().optional().default(0),
      otherDiscountsValue: z.number().optional().default(0),
      grossProfit: z.number(),
      netProfit: z.number(),
      profitMarginPercent: z.number(),
    })
  ),
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("calculator:export");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = exportRequestSchema.parse(body);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Precificacao");

    const columns: Array<{ header: string; key: string; width: number }> = [
      { header: "SKU", key: "sku", width: 18 },
      { header: "ITEM", key: "name", width: 38 },
      { header: "CUSTO", key: "costPrice", width: 14 },
      { header: "Valor VENDA", key: "salePrice", width: 15 },
      { header: "TAXA", key: "feeValue", width: 14 },
      { header: "FRETE", key: "freightValue", width: 14 },
    ];
    if (data.includeOtherAdditions) {
      columns.push({
        header: "OUTROS ACRÉSC.",
        key: "otherAdditionsValue",
        width: 16,
      });
    }
    if (data.includeOtherDiscounts) {
      columns.push({
        header: "OUTROS DESC.",
        key: "otherDiscountsValue",
        width: 16,
      });
    }
    columns.push(
      { header: "L. BRUTO (Pre impostos)", key: "grossProfit", width: 24 },
      { header: "LUCRO LÍQ.", key: "netProfit", width: 15 },
      { header: "% LUCRO", key: "profitMarginPercent", width: 13 }
    );

    sheet.columns = columns;

    sheet.getRow(1).font = { bold: true };

    for (const row of data.rows) {
      sheet.addRow({
        sku: row.sku,
        name: row.name,
        costPrice: row.costPrice,
        salePrice: row.salePrice,
        feeValue: row.feeValue,
        freightValue: row.freightValue,
        ...(data.includeOtherAdditions
          ? { otherAdditionsValue: row.otherAdditionsValue }
          : {}),
        ...(data.includeOtherDiscounts
          ? { otherDiscountsValue: row.otherDiscountsValue }
          : {}),
        grossProfit: row.grossProfit,
        netProfit: row.netProfit,
        profitMarginPercent: row.profitMarginPercent / 100,
      });
    }

    const currencyFormat = 'R$ #,##0.00;[Red]-R$ #,##0.00;"-"';
    const currencyCols = [
      "costPrice",
      "salePrice",
      "feeValue",
      "freightValue",
      ...(data.includeOtherAdditions ? ["otherAdditionsValue"] : []),
      ...(data.includeOtherDiscounts ? ["otherDiscountsValue"] : []),
      "grossProfit",
      "netProfit",
    ];
    for (const colKey of currencyCols) {
      sheet.getColumn(colKey).numFmt = currencyFormat;
    }
    sheet.getColumn("profitMarginPercent").numFmt = "0.00%";

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const safeSlug = slugify(data.platformName) || "plataforma";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="precificacao-${safeSlug}.xlsx"`,
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível exportar a tabela para Excel."
    );
  }
}
