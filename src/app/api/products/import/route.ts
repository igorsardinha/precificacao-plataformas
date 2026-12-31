import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { bulkUpdateProducts, chunkArray } from "@/lib/db-batch";
import { hasPermission } from "@/lib/permissions";
import {
  recordPriceCostHistoryEntries,
  type RecordPriceHistoryInput,
} from "@/lib/price-history-server";
import { prisma } from "@/lib/prisma";
import { parseProductSpreadsheet } from "@/lib/product-import";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

type ProductImportRowStatus =
  | "create"
  | "update"
  | "skipped"
  | "invalid"
  | "duplicate_in_file";

interface AnalyzedProductImportRow {
  rowNumber: number;
  sku: string;
  ean: string | null;
  name: string;
  brand: string | null;
  category: string | null;
  supplier: string | null;
  costPrice: number;
  competitorPrice: number | null;
  minMarginPercent: number | null;
  weight: number | null;
  width: number | null;
  length: number | null;
  height: number | null;
  existingProductId: number | null;
  status: ProductImportRowStatus;
  message: string;
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("products:import");
    if (auth.response) return auth.response;

    const canEdit = hasPermission(auth.user.permissions, "products:edit");
    const formData = await request.formData();
    const file = formData.get("file");
    const dryRun = formData.get("dryRun") === "true";
    const mode =
      formData.get("mode") === "skip_existing" ? "skip_existing" : "upsert";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Selecione um arquivo .xlsx ou .csv para importar." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "O arquivo enviado está vazio." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "O arquivo excede o limite máximo de 5 MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let parsedRows;
    try {
      parsedRows = await parseProductSpreadsheet(buffer, file.name);
    } catch (parseErr) {
      return NextResponse.json(
        {
          error:
            parseErr instanceof Error
              ? parseErr.message
              : "Não foi possível ler a planilha de produtos.",
        },
        { status: 400 }
      );
    }

    const existingProducts = await prisma.product.findMany({
      select: { id: true, sku: true, name: true, costPrice: true },
    });

    const productBySku = new Map<
      string,
      { id: number; sku: string; name: string; costPrice: unknown }
    >();
    const existingCostById = new Map<number, number>();
    for (const p of existingProducts) {
      productBySku.set(p.sku.trim().toLowerCase(), p);
      existingCostById.set(p.id, Number(p.costPrice));
    }

    const seenSkus = new Set<string>();
    const analyzedRows: AnalyzedProductImportRow[] = parsedRows.map((row) => {
      const normalizedSku = row.sku.trim().toLowerCase();

      if (row.parseError) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          ean: row.ean,
          name: row.name,
          brand: row.brand,
          category: row.category,
          supplier: row.supplier,
          costPrice: row.costPrice,
          competitorPrice: row.competitorPrice,
          minMarginPercent: row.minMarginPercent,
          weight: row.weight,
          width: row.width,
          length: row.length,
          height: row.height,
          existingProductId: null,
          status: "invalid",
          message: row.parseError,
        };
      }

      if (seenSkus.has(normalizedSku)) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          ean: row.ean,
          name: row.name,
          brand: row.brand,
          category: row.category,
          supplier: row.supplier,
          costPrice: row.costPrice,
          competitorPrice: row.competitorPrice,
          minMarginPercent: row.minMarginPercent,
          weight: row.weight,
          width: row.width,
          length: row.length,
          height: row.height,
          existingProductId: null,
          status: "duplicate_in_file",
          message: "SKU repetido nesta planilha.",
        };
      }
      seenSkus.add(normalizedSku);

      const matched = productBySku.get(normalizedSku);
      if (matched) {
        if (mode === "skip_existing") {
          return {
            rowNumber: row.rowNumber,
            sku: matched.sku,
            ean: row.ean,
            name: row.name,
            brand: row.brand,
            category: row.category,
            supplier: row.supplier,
            costPrice: row.costPrice,
            competitorPrice: row.competitorPrice,
            minMarginPercent: row.minMarginPercent,
            weight: row.weight,
            width: row.width,
            length: row.length,
            height: row.height,
            existingProductId: matched.id,
            status: "skipped",
            message: "SKU já cadastrado (será ignorado).",
          };
        }

        if (!canEdit) {
          return {
            rowNumber: row.rowNumber,
            sku: matched.sku,
            ean: row.ean,
            name: row.name,
            brand: row.brand,
            category: row.category,
            supplier: row.supplier,
            costPrice: row.costPrice,
            competitorPrice: row.competitorPrice,
            minMarginPercent: row.minMarginPercent,
            weight: row.weight,
            width: row.width,
            length: row.length,
            height: row.height,
            existingProductId: matched.id,
            status: "invalid",
            message: "Seu perfil não possui permissão para atualizar produtos existentes.",
          };
        }

        return {
          rowNumber: row.rowNumber,
          sku: matched.sku,
          ean: row.ean,
          name: row.name,
          brand: row.brand,
          category: row.category,
          supplier: row.supplier,
          costPrice: row.costPrice,
          competitorPrice: row.competitorPrice,
          minMarginPercent: row.minMarginPercent,
          weight: row.weight,
          width: row.width,
          length: row.length,
          height: row.height,
          existingProductId: matched.id,
          status: "update",
          message: "Atualizará o produto existente.",
        };
      }

      return {
        rowNumber: row.rowNumber,
        sku: row.sku,
        ean: row.ean,
        name: row.name,
        brand: row.brand,
        category: row.category,
        supplier: row.supplier,
        costPrice: row.costPrice,
        competitorPrice: row.competitorPrice,
        minMarginPercent: row.minMarginPercent,
        weight: row.weight,
        width: row.width,
        length: row.length,
        height: row.height,
        existingProductId: null,
        status: "create",
        message: "Criará novo produto.",
      };
    });

    let created = 0;
    let updated = 0;
    let toUpdate: AnalyzedProductImportRow[] = [];
    let toCreate: AnalyzedProductImportRow[] = [];

    if (!dryRun) {
      const actionable = analyzedRows.filter(
        (r) =>
          (r.status === "create" || r.status === "update") && r.weight !== null
      );

      toUpdate = actionable.filter(
        (r) => r.status === "update" && r.existingProductId !== null
      );
      toCreate = actionable.filter((r) => r.status === "create");

      await prisma.$transaction(
        async (tx) => {
          if (toUpdate.length > 0) {
            await bulkUpdateProducts(
              tx,
              toUpdate.map((item) => ({
                id: item.existingProductId!,
                ean: item.ean,
                name: item.name,
                brand: item.brand,
                category: item.category,
                supplier: item.supplier,
                costPrice: item.costPrice,
                competitorPrice: item.competitorPrice,
                minMarginPercent: item.minMarginPercent,
                weight: item.weight!,
                width: item.width,
                length: item.length,
                height: item.height,
              }))
            );
            updated = toUpdate.length;
          }

          for (const chunk of chunkArray(toCreate, 500)) {
            await tx.product.createMany({
              data: chunk.map((item) => ({
                sku: item.sku,
                ean: item.ean,
                name: item.name,
                brand: item.brand,
                category: item.category,
                supplier: item.supplier,
                costPrice: item.costPrice,
                competitorPrice: item.competitorPrice,
                minMarginPercent: item.minMarginPercent,
                weight: item.weight!,
                width: item.width,
                length: item.length,
                height: item.height,
                isKit: false,
              })),
            });
            created += chunk.length;
          }
        },
        { timeout: 30000 }
      );
    }

    if (!dryRun && (created > 0 || updated > 0)) {
      const historyEntries: RecordPriceHistoryInput[] = [];
      for (const item of toUpdate) {
        const prevCost = existingCostById.get(item.existingProductId!) ?? null;
        if (prevCost !== null && Math.abs(item.costPrice - prevCost) >= 0.005) {
          historyEntries.push({
            productId: item.existingProductId!,
            eventType: "cost_base",
            previousValue: prevCost,
            newValue: item.costPrice,
            source: "import",
            userId: auth.user.id,
            userName: auth.user.name,
          });
        }
      }
      if (toCreate.length > 0) {
        const createdRows = await prisma.product.findMany({
          where: { sku: { in: toCreate.map((item) => item.sku) } },
          select: { id: true, costPrice: true },
        });
        for (const row of createdRows) {
          if (Number(row.costPrice) > 0) {
            historyEntries.push({
              productId: row.id,
              eventType: "cost_base",
              previousValue: null,
              newValue: Number(row.costPrice),
              source: "import",
              userId: auth.user.id,
              userName: auth.user.name,
            });
          }
        }
      }
      if (historyEntries.length > 0) {
        await recordPriceCostHistoryEntries(historyEntries);
      }

      await recordAuditLog({
        userId: auth.user.id,
        userName: auth.user.name,
        userEmail: auth.user.email,
        action: "IMPORT",
        entity: "product",
        summary: `Importou planilha de produtos (${created} criado(s), ${updated} atualizado(s)).`,
        details: { mode, created, updated, totalRows: analyzedRows.length },
        request,
      });
    }

    const summary = {
      totalRows: analyzedRows.length,
      validCreate: analyzedRows.filter((r) => r.status === "create").length,
      validUpdate: analyzedRows.filter((r) => r.status === "update").length,
      skipped: analyzedRows.filter((r) => r.status === "skipped").length,
      invalid: analyzedRows.filter((r) => r.status === "invalid").length,
      duplicateInFile: analyzedRows.filter(
        (r) => r.status === "duplicate_in_file"
      ).length,
      created,
      updated,
    };

    return NextResponse.json({
      dryRun,
      summary,
      rows: analyzedRows,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível processar a importação da planilha de produtos."
    );
  }
}
