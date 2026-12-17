import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import {
  buildManagerReport,
  type MarginHealthStatus,
  type NegotiationValidityStatus,
} from "@/lib/manager-reports";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  serializeFeeTable,
  serializePlatform,
  serializePricingTable,
  serializeProduct,
  serializeProductPlatformPrice,
  serializeShippingTable,
  serializeSpecialNegotiation,
} from "@/lib/serializers";
import { getSystemParameters } from "@/lib/system-parameters";

const exportReportSchema = z.object({
  lowMarginThreshold: z.number().min(0).max(100).optional(),
  platformId: z.number().int().positive().nullable().optional(),
  pricingTableId: z.number().int().positive().nullable().optional(),
  productType: z.enum(["all", "simple", "kit"]).default("all"),
  search: z.string().max(120).optional().default(""),
});

const CURRENCY_FMT = 'R$ #,##0.00;[Red]-R$ #,##0.00;"-"';
const PERCENT_FMT = "0.00%";

function marginStatusLabel(status: MarginHealthStatus): string {
  switch (status) {
    case "negative":
      return "Prejuízo";
    case "low":
      return "Margem Baixa";
    case "healthy":
      return "Saudável";
  }
}

function negotiationStatusLabel(status: NegotiationValidityStatus): string {
  switch (status) {
    case "vigente":
      return "Vigente";
    case "vence_em_breve":
      return "Vence em breve";
    case "futura":
      return "Futura";
    case "expirada":
      return "Expirada";
    case "inativa":
      return "Inativa";
  }
}

function costSourceLabel(source: string): string {
  if (source === "negotiation") return "Condição Comercial";
  if (source === "kit_components") return "Composição do Kit";
  return "Custo Base";
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("reports:export");
    if (auth.response) return auth.response;

    if (
      !hasPermission(auth.user.permissions, "products:view") ||
      !hasPermission(auth.user.permissions, "platforms:view")
    ) {
      return NextResponse.json(
        {
          error:
            "Você não tem permissão para exportar relatórios gerenciais.",
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const filters = exportReportSchema.parse(body);

    const [
      sysParams,
      productsRaw,
      platformsRaw,
      savedPricesRaw,
      pricingTablesRaw,
      negotiationsRaw,
    ] = await Promise.all([
      getSystemParameters(),
      prisma.product.findMany({
        orderBy: { id: "asc" },
        include: {
          specialNegotiations: {
            where: { active: true },
            orderBy: { updatedAt: "desc" },
            select: {
              purchasePrice: true,
              active: true,
              validFrom: true,
              validUntil: true,
            },
          },
          kitItems: {
            orderBy: { id: "asc" },
            include: {
              componentProduct: {
                include: {
                  specialNegotiations: {
                    where: { active: true },
                    orderBy: { updatedAt: "desc" },
                    select: {
                      purchasePrice: true,
                      active: true,
                      validFrom: true,
                      validUntil: true,
                    },
                  },
                },
              },
            },
          },
          _count: { select: { includedInKits: true } },
        },
      }),
      prisma.platform.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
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
      prisma.productPlatformPrice.findMany({
        orderBy: { productId: "asc" },
      }),
      prisma.pricingTable.findMany({
        orderBy: { updatedAt: "desc" },
        include: {
          platform: {
            select: { id: true, name: true, slug: true, color: true },
          },
          shippingTable: { select: { id: true, name: true } },
          feeTable: { select: { id: true, name: true } },
          tableType: { select: { id: true, name: true } },
          pricingType: { select: { id: true, name: true } },
          createdBy: { select: { id: true, name: true } },
          items: { orderBy: { productId: "asc" } },
          _count: { select: { items: true } },
        },
      }),
      prisma.specialNegotiation.findMany({
        orderBy: [{ active: "desc" }, { updatedAt: "desc" }],
        include: {
          product: {
            select: {
              id: true,
              sku: true,
              ean: true,
              name: true,
              costPrice: true,
            },
          },
        },
      }),
    ]);

    const products = productsRaw.map(serializeProduct);
    const platforms = platformsRaw.map((platform) => ({
      ...serializePlatform(platform),
      shippingTables: platform.shippingTables.map(serializeShippingTable),
      feeTables: platform.feeTables.map(serializeFeeTable),
    }));
    const savedPrices = savedPricesRaw.map(serializeProductPlatformPrice);
    const pricingTables = pricingTablesRaw.map(serializePricingTable);
    const negotiations = negotiationsRaw.map(serializeSpecialNegotiation);

    const report = buildManagerReport({
      products,
      platforms,
      savedPrices,
      pricingTables,
      negotiations,
      lowMarginThreshold:
        filters.lowMarginThreshold ?? sysParams.lowMarginThreshold,
      expiringDaysWindow: sysParams.negotiationExpiryWarningDays,
      defaultTaxRateOnCost: sysParams.defaultTaxRateOnCost,
      taxBaseMode: sysParams.taxBaseMode,
      volumetricConfig: {
        useVolumetricWeight: sysParams.useVolumetricWeight,
        volumetricDivisor: sysParams.volumetricDivisor,
      },
      freeShippingOverrides: {
        mandatoryThreshold: sysParams.freeShippingMandatoryThreshold,
        minCost: sysParams.freeShippingMinCost,
      },
    });

    const selectedTable = filters.pricingTableId
      ? report.pricingTableMetrics.find(
          (t) => t.tableId === filters.pricingTableId
        ) ?? null
      : null;

    const baseRows = selectedTable ? selectedTable.rows : report.productRows;
    const searchTerm = filters.search.trim().toLowerCase();

    const filteredRows = baseRows.filter((row) => {
      if (!selectedTable && filters.platformId && row.platformId !== filters.platformId) {
        return false;
      }
      if (filters.productType === "simple" && row.isKit) return false;
      if (filters.productType === "kit" && !row.isKit) return false;
      if (searchTerm) {
        const matchesSearch =
          row.sku.toLowerCase().includes(searchTerm) ||
          (row.ean?.toLowerCase().includes(searchTerm) ?? false) ||
          row.productName.toLowerCase().includes(searchTerm);
        if (!matchesSearch) return false;
      }
      return true;
    });

    const workbook = new ExcelJS.Workbook();

    // 1. Resumo Executivo
    const summarySheet = workbook.addWorksheet("Resumo Executivo");
    summarySheet.columns = [
      { header: "Indicador", key: "label", width: 42 },
      { header: "Valor", key: "value", width: 26 },
    ];
    summarySheet.getRow(1).font = { bold: true };

    const summaryRows: Array<{ label: string; value: string | number; fmt?: string }> = [
      { label: "Total de Produtos Cadastrados", value: report.summary.totalProducts },
      { label: "Produtos Simples", value: report.summary.simpleProductsCount },
      { label: "Kits", value: report.summary.kitsCount },
      {
        label: "Cobertura de Precificação (%)",
        value: report.summary.pricingCoveragePercent / 100,
        fmt: PERCENT_FMT,
      },
      {
        label: "Produtos sem Preço Configurado",
        value: report.unpricedProducts.length,
      },
      {
        label: "Produtos com Custo Zerado",
        value: report.summary.productsZeroCostCount,
      },
      {
        label: "Produtos sem EAN",
        value: report.summary.productsWithoutEanCount,
      },
      {
        label: "Plataformas Ativas",
        value: `${report.summary.activePlatformsCount} / ${report.summary.totalPlatformsCount}`,
      },
      {
        label: "Tabelas de Precificação Criadas",
        value: report.summary.totalPricingTablesCount,
      },
      {
        label: "Margem Líquida Média Geral (%)",
        value: report.summary.averageNetMarginPercent / 100,
        fmt: PERCENT_FMT,
      },
      {
        label: "Lucro Líquido Médio (R$)",
        value: report.summary.averageNetProfit,
        fmt: CURRENCY_FMT,
      },
      {
        label: "Itens em Prejuízo (Lucro Líq. < R$ 0)",
        value: report.summary.negativeProfitCount,
      },
      {
        label: `Itens com Margem Baixa (< ${report.lowMarginThreshold}%)`,
        value: report.summary.lowMarginCount,
      },
      {
        label: "Condições Comerciais Vigentes",
        value: report.summary.activeNegotiationsCount,
      },
      {
        label: "Economia Unitária Total (R$)",
        value: report.summary.totalUnitSavings,
        fmt: CURRENCY_FMT,
      },
      {
        label: "Desconto Médio das Condições (%)",
        value: report.summary.averageDiscountPercent / 100,
        fmt: PERCENT_FMT,
      },
    ];

    for (const item of summaryRows) {
      const added = summarySheet.addRow({
        label: item.label,
        value: item.value,
      });
      if (item.fmt) {
        added.getCell("value").numFmt = item.fmt;
      }
    }

    // 2. Por Plataforma
    const platformSheet = workbook.addWorksheet("Por Plataforma");
    platformSheet.columns = [
      { header: "Plataforma", key: "platformName", width: 22 },
      { header: "Status", key: "status", width: 12 },
      { header: "Comissão %", key: "commissionRate", width: 14 },
      { header: "Taxa Fixa", key: "fixedFee", width: 14 },
      { header: "SKUs Precificados", key: "pricedCount", width: 18 },
      { header: "Preço Médio", key: "averageSalePrice", width: 16 },
      { header: "Custo Médio", key: "averageCost", width: 16 },
      { header: "Taxa Média", key: "averageFee", width: 15 },
      { header: "Frete Médio", key: "averageFreight", width: 15 },
      { header: "Lucro Líq. Médio", key: "averageNetProfit", width: 18 },
      { header: "% Lucro Médio", key: "averageMarginPercent", width: 16 },
      { header: "Prejuízo", key: "negativeProfitCount", width: 12 },
      { header: "Margem Baixa", key: "lowMarginCount", width: 14 },
    ];
    platformSheet.getRow(1).font = { bold: true };

    for (const metric of report.platformMetrics) {
      platformSheet.addRow({
        platformName: metric.platformName,
        status: metric.active ? "Ativa" : "Inativa",
        commissionRate: metric.commissionRate / 100,
        fixedFee: metric.fixedFee,
        pricedCount: metric.pricedCount,
        averageSalePrice: metric.averageSalePrice,
        averageCost: metric.averageCost,
        averageFee: metric.averageFee,
        averageFreight: metric.averageFreight,
        averageNetProfit: metric.averageNetProfit,
        averageMarginPercent: metric.averageMarginPercent / 100,
        negativeProfitCount: metric.negativeProfitCount,
        lowMarginCount: metric.lowMarginCount,
      });
    }
    for (const colKey of [
      "fixedFee",
      "averageSalePrice",
      "averageCost",
      "averageFee",
      "averageFreight",
      "averageNetProfit",
    ]) {
      platformSheet.getColumn(colKey).numFmt = CURRENCY_FMT;
    }
    for (const colKey of ["commissionRate", "averageMarginPercent"]) {
      platformSheet.getColumn(colKey).numFmt = PERCENT_FMT;
    }

    // 3. Produtos e Margens
    const productsSheet = workbook.addWorksheet("Produtos e Margens");
    productsSheet.columns = [
      { header: "SKU", key: "sku", width: 18 },
      { header: "EAN", key: "ean", width: 16 },
      { header: "Produto", key: "productName", width: 36 },
      { header: "Tipo", key: "type", width: 12 },
      { header: "Canal / Tabela", key: "sourceLabel", width: 24 },
      { header: "Origem Custo", key: "costSource", width: 20 },
      { header: "Custo", key: "costPrice", width: 14 },
      { header: "Valor Venda", key: "salePrice", width: 15 },
      { header: "Taxa", key: "feeValue", width: 14 },
      { header: "Frete", key: "freightValue", width: 14 },
      { header: "Outros Acrésc.", key: "otherAdditionsValue", width: 16 },
      { header: "Outros Desc.", key: "otherDiscountsValue", width: 16 },
      { header: "L. Bruto", key: "grossProfit", width: 15 },
      { header: "Lucro Líq.", key: "netProfit", width: 15 },
      { header: "% Lucro", key: "profitMarginPercent", width: 13 },
      { header: "Situação", key: "status", width: 16 },
    ];
    productsSheet.getRow(1).font = { bold: true };

    for (const row of filteredRows) {
      productsSheet.addRow({
        sku: row.sku,
        ean: row.ean ?? "-",
        productName: row.productName,
        type: row.isKit ? "Kit" : "Simples",
        sourceLabel: row.sourceLabel,
        costSource: costSourceLabel(row.costSource),
        costPrice: row.costPrice,
        salePrice: row.salePrice,
        feeValue: row.feeValue,
        freightValue: row.freightValue,
        otherAdditionsValue: row.otherAdditionsValue,
        otherDiscountsValue: row.otherDiscountsValue,
        grossProfit: row.grossProfit,
        netProfit: row.netProfit,
        profitMarginPercent: row.profitMarginPercent / 100,
        status: marginStatusLabel(row.status),
      });
    }
    for (const colKey of [
      "costPrice",
      "salePrice",
      "feeValue",
      "freightValue",
      "otherAdditionsValue",
      "otherDiscountsValue",
      "grossProfit",
      "netProfit",
    ]) {
      productsSheet.getColumn(colKey).numFmt = CURRENCY_FMT;
    }
    productsSheet.getColumn("profitMarginPercent").numFmt = PERCENT_FMT;

    // 4. Tabelas Criadas
    const tablesSheet = workbook.addWorksheet("Tabelas Criadas");
    tablesSheet.columns = [
      { header: "Tabela", key: "tableName", width: 28 },
      { header: "Plataforma", key: "platformName", width: 20 },
      { header: "Tipo de Tabela", key: "tableTypeName", width: 18 },
      { header: "Tipo de Precificação", key: "pricingTypeName", width: 22 },
      { header: "Itens", key: "itemCount", width: 10 },
      { header: "Itens Precificados", key: "pricedItemCount", width: 18 },
      { header: "Margem Alvo %", key: "targetMargin", width: 15 },
      { header: "% Lucro Médio", key: "averageMarginPercent", width: 15 },
      { header: "Lucro Líq. Médio", key: "averageNetProfit", width: 17 },
      { header: "Prejuízo", key: "negativeProfitCount", width: 12 },
      { header: "Margem Baixa", key: "lowMarginCount", width: 14 },
      { header: "Atualizada em", key: "updatedAt", width: 16 },
    ];
    tablesSheet.getRow(1).font = { bold: true };

    for (const table of report.pricingTableMetrics) {
      tablesSheet.addRow({
        tableName: table.tableName,
        platformName: table.platformName,
        tableTypeName: table.tableTypeName ?? "-",
        pricingTypeName: table.pricingTypeName ?? "-",
        itemCount: table.itemCount,
        pricedItemCount: table.pricedItemCount,
        targetMargin: table.targetMargin / 100,
        averageMarginPercent: table.averageMarginPercent / 100,
        averageNetProfit: table.averageNetProfit,
        negativeProfitCount: table.negativeProfitCount,
        lowMarginCount: table.lowMarginCount,
        updatedAt: table.updatedAt.slice(0, 10),
      });
    }
    tablesSheet.getColumn("averageNetProfit").numFmt = CURRENCY_FMT;
    tablesSheet.getColumn("targetMargin").numFmt = PERCENT_FMT;
    tablesSheet.getColumn("averageMarginPercent").numFmt = PERCENT_FMT;

    // 5. Condições Comerciais
    const negSheet = workbook.addWorksheet("Condicoes Comerciais");
    negSheet.columns = [
      { header: "SKU", key: "sku", width: 18 },
      { header: "EAN", key: "ean", width: 16 },
      { header: "Produto", key: "productName", width: 34 },
      { header: "Fornecedor", key: "supplier", width: 22 },
      { header: "Custo Base", key: "baseCostPrice", width: 15 },
      { header: "Preço Condição", key: "purchasePrice", width: 16 },
      { header: "Economia Unit.", key: "unitSavings", width: 16 },
      { header: "Desconto %", key: "discountPercent", width: 13 },
      { header: "Validade Início", key: "validFrom", width: 15 },
      { header: "Validade Fim", key: "validUntil", width: 15 },
      { header: "Status", key: "status", width: 16 },
    ];
    negSheet.getRow(1).font = { bold: true };

    for (const neg of report.negotiationMetrics) {
      negSheet.addRow({
        sku: neg.sku,
        ean: neg.ean ?? "-",
        productName: neg.productName,
        supplier: neg.supplier ?? "-",
        baseCostPrice: neg.baseCostPrice,
        purchasePrice: neg.purchasePrice,
        unitSavings: neg.unitSavings,
        discountPercent: neg.discountPercent / 100,
        validFrom: neg.validFrom ?? "-",
        validUntil: neg.validUntil ?? "-",
        status: negotiationStatusLabel(neg.status),
      });
    }
    for (const colKey of ["baseCostPrice", "purchasePrice", "unitSavings"]) {
      negSheet.getColumn(colKey).numFmt = CURRENCY_FMT;
    }
    negSheet.getColumn("discountPercent").numFmt = PERCENT_FMT;

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="relatorio-gestor-precificahub.xlsx"',
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível exportar o relatório do gestor."
    );
  }
}
