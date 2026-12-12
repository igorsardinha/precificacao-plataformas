import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { slugify } from "@/lib/validators";

const exportRequestSchema = z.object({
  platformName: z.string().trim().min(1).max(100),
  format: z
    .enum(["analytical", "marketplace_xlsx", "marketplace_csv"])
    .default("analytical"),
  includeOtherAdditions: z.boolean().default(false),
  includeOtherDiscounts: z.boolean().default(false),
  rows: z.array(
    z.object({
      sku: z.string(),
      ean: z.string().nullable().optional(),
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
      markupPercent: z.number().optional(),
      markupFactor: z.number().optional(),
    })
  ),
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("calculator:export");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = exportRequestSchema.parse(body);
    const safeSlug = slugify(data.platformName) || "plataforma";

    if (data.format === "marketplace_csv") {
      const lines = ["SKU;EAN;Nome do Produto;Preco de Venda"];
      for (const row of data.rows) {
        const cleanSku = row.sku.replace(/;/g, "");
        const cleanEan = (row.ean ?? "").replace(/;/g, "");
        const cleanName = row.name.replace(/;/g, ",");
        const priceStr = row.salePrice.toFixed(2).replace(".", ",");
        lines.push(`${cleanSku};${cleanEan};${cleanName};${priceStr}`);
      }
      const csvContent = `\uFEFF${lines.join("\r\n")}\r\n`;

      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="precos-marketplace-${safeSlug}.csv"`,
        },
      });
    }

    const workbook = new ExcelJS.Workbook();

    if (data.format === "marketplace_xlsx") {
      const sheet = workbook.addWorksheet("Precos Marketplace");
      sheet.columns = [
        { header: "SKU", key: "sku", width: 20 },
        { header: "EAN", key: "ean", width: 18 },
        { header: "Nome do Produto", key: "name", width: 42 },
        { header: "Preco de Venda", key: "salePrice", width: 18 },
      ];
      sheet.getRow(1).font = { bold: true };
      sheet.getColumn("sku").numFmt = "@";
      sheet.getColumn("ean").numFmt = "@";
      sheet.getColumn("salePrice").numFmt = "0.00";

      for (const row of data.rows) {
        sheet.addRow({
          sku: row.sku,
          ean: row.ean ?? "",
          name: row.name,
          salePrice: Number(row.salePrice.toFixed(2)),
        });
      }

      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="precos-marketplace-${safeSlug}.xlsx"`,
        },
      });
    }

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
      { header: "% LUCRO", key: "profitMarginPercent", width: 13 },
      { header: "MARKUP %", key: "markupPercent", width: 13 },
      { header: "FATOR", key: "markupFactor", width: 11 }
    );

    sheet.columns = columns;
    sheet.getRow(1).font = { bold: true };

    for (const row of data.rows) {
      const computedMarkupPercent =
        row.markupPercent ??
        (row.costPrice > 0 && row.salePrice > 0
          ? (row.netProfit / row.costPrice) * 100
          : 0);
      const computedMarkupFactor =
        row.markupFactor ??
        (row.costPrice > 0 && row.salePrice > 0
          ? row.salePrice / row.costPrice
          : 0);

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
        markupPercent: computedMarkupPercent / 100,
        markupFactor: Number(computedMarkupFactor.toFixed(2)),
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
    sheet.getColumn("markupPercent").numFmt = "0.00%";
    sheet.getColumn("markupFactor").numFmt = '0.00"x"';

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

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
