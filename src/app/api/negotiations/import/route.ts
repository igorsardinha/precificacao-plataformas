import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { bulkUpdateSpecialNegotiations, chunkArray } from "@/lib/db-batch";
import { parseNegotiationSpreadsheet } from "@/lib/negotiation-import";
import { prisma } from "@/lib/prisma";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

type ImportRowStatus =
  | "create"
  | "update"
  | "not_found"
  | "invalid"
  | "duplicate_in_file";

interface AnalyzedRow {
  rowNumber: number;
  sku: string;
  productId: number | null;
  productName: string | null;
  currentPrice: number | null;
  purchasePrice: number | null;
  supplier: string | null;
  notes: string | null;
  validFrom: string | null;
  validUntil: string | null;
  status: ImportRowStatus;
  message: string;
  _validFromDate: Date | null;
  _validUntilDate: Date | null;
  _activeNegId: number | null;
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("negotiations:import");
    if (auth.response) return auth.response;

    const formData = await request.formData();
    const file = formData.get("file");
    const dryRun = formData.get("dryRun") === "true";
    const mode =
      formData.get("mode") === "replace_history"
        ? "replace_history"
        : "upsert_active";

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
      parsedRows = await parseNegotiationSpreadsheet(buffer, file.name);
    } catch (parseErr) {
      return NextResponse.json(
        {
          error:
            parseErr instanceof Error
              ? parseErr.message
              : "Não foi possível ler a planilha.",
        },
        { status: 400 }
      );
    }

    const allProducts = await prisma.product.findMany({
      select: {
        id: true,
        sku: true,
        name: true,
        specialNegotiations: {
          where: { active: true },
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: { id: true, purchasePrice: true },
        },
      },
    });

    const productBySkuLower = new Map(
      allProducts.map((p) => [p.sku.trim().toLowerCase(), p])
    );

    const seenSkus = new Set<string>();
    const analyzedRows: AnalyzedRow[] = parsedRows.map((row) => {
      const normalizedSku = row.sku.trim().toLowerCase();

      if (row.parseError || row.purchasePrice === null) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          productId: null,
          productName: null,
          currentPrice: null,
          purchasePrice: row.purchasePrice,
          supplier: row.supplier,
          notes: row.notes,
          validFrom: row.validFrom
            ? row.validFrom.toISOString().slice(0, 10)
            : null,
          validUntil: row.validUntil
            ? row.validUntil.toISOString().slice(0, 10)
            : null,
          status: "invalid",
          message: row.parseError ?? "Dados inválidos na linha.",
          _validFromDate: row.validFrom,
          _validUntilDate: row.validUntil,
          _activeNegId: null,
        };
      }

      if (seenSkus.has(normalizedSku)) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          productId: null,
          productName: null,
          currentPrice: null,
          purchasePrice: row.purchasePrice,
          supplier: row.supplier,
          notes: row.notes,
          validFrom: row.validFrom
            ? row.validFrom.toISOString().slice(0, 10)
            : null,
          validUntil: row.validUntil
            ? row.validUntil.toISOString().slice(0, 10)
            : null,
          status: "duplicate_in_file",
          message: "SKU duplicado nesta planilha (ignorada para evitar conflito).",
          _validFromDate: row.validFrom,
          _validUntilDate: row.validUntil,
          _activeNegId: null,
        };
      }

      seenSkus.add(normalizedSku);

      const matchedProduct = productBySkuLower.get(normalizedSku);
      if (!matchedProduct) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          productId: null,
          productName: null,
          currentPrice: null,
          purchasePrice: row.purchasePrice,
          supplier: row.supplier,
          notes: row.notes,
          validFrom: row.validFrom
            ? row.validFrom.toISOString().slice(0, 10)
            : null,
          validUntil: row.validUntil
            ? row.validUntil.toISOString().slice(0, 10)
            : null,
          status: "not_found",
          message: "SKU não cadastrado no catálogo de produtos.",
          _validFromDate: row.validFrom,
          _validUntilDate: row.validUntil,
          _activeNegId: null,
        };
      }

      const activeNeg = matchedProduct.specialNegotiations[0] ?? null;
      const isUpdate = mode === "upsert_active" && activeNeg !== null;

      return {
        rowNumber: row.rowNumber,
        sku: matchedProduct.sku,
        productId: matchedProduct.id,
        productName: matchedProduct.name,
        currentPrice: activeNeg ? Number(activeNeg.purchasePrice) : null,
        purchasePrice: row.purchasePrice,
        supplier: row.supplier,
        notes: row.notes,
        validFrom: row.validFrom
          ? row.validFrom.toISOString().slice(0, 10)
          : null,
        validUntil: row.validUntil
          ? row.validUntil.toISOString().slice(0, 10)
          : null,
        status: isUpdate ? "update" : "create",
        message: isUpdate
          ? "Atualizará a condição comercial ativa atual."
          : activeNeg
            ? "Desativará a anterior e criará nova condição comercial."
            : "Criará nova condição comercial.",
        _validFromDate: row.validFrom,
        _validUntilDate: row.validUntil,
        _activeNegId: activeNeg?.id ?? null,
      };
    });

    let created = 0;
    let updated = 0;

    if (!dryRun) {
      const actionable = analyzedRows.filter(
        (r) =>
          (r.status === "create" || r.status === "update") &&
          r.productId !== null &&
          r.purchasePrice !== null
      );

      const toUpdate = actionable.filter(
        (r) => r.status === "update" && r._activeNegId !== null
      );
      const toCreate = actionable.filter(
        (r) => r.status === "create" || r._activeNegId === null
      );

      await prisma.$transaction(
        async (tx) => {
          if (toUpdate.length > 0) {
            await bulkUpdateSpecialNegotiations(
              tx,
              toUpdate.map((item) => ({
                id: item._activeNegId!,
                purchasePrice: item.purchasePrice!,
                supplier: item.supplier,
                notes: item.notes,
                validFrom: item._validFromDate,
                validUntil: item._validUntilDate,
                source: "import",
              }))
            );
            updated = toUpdate.length;
          }

          if (toCreate.length > 0) {
            await tx.specialNegotiation.updateMany({
              where: {
                productId: { in: toCreate.map((i) => i.productId!) },
                active: true,
              },
              data: { active: false },
            });

            for (const chunk of chunkArray(toCreate, 500)) {
              await tx.specialNegotiation.createMany({
                data: chunk.map((item) => ({
                  productId: item.productId!,
                  purchasePrice: item.purchasePrice!,
                  supplier: item.supplier,
                  notes: item.notes,
                  validFrom: item._validFromDate,
                  validUntil: item._validUntilDate,
                  active: true,
                  source: "import",
                })),
              });
              created += chunk.length;
            }
          }
        },
        { timeout: 30000 }
      );
    }

    if (!dryRun && (created > 0 || updated > 0)) {
      await recordAuditLog({
        userId: auth.user.id,
        userName: auth.user.name,
        userEmail: auth.user.email,
        action: "IMPORT",
        entity: "negotiation",
        summary: `Importou planilha de condições comerciais (${created} criada(s), ${updated} atualizada(s)).`,
        details: { mode, created, updated, total: analyzedRows.length },
        request,
      });
    }

    const summary = {
      total: analyzedRows.length,
      validCreate: analyzedRows.filter((r) => r.status === "create").length,
      validUpdate: analyzedRows.filter((r) => r.status === "update").length,
      notFound: analyzedRows.filter((r) => r.status === "not_found").length,
      invalid: analyzedRows.filter((r) => r.status === "invalid").length,
      duplicateInFile: analyzedRows.filter(
        (r) => r.status === "duplicate_in_file"
      ).length,
      created,
      updated,
      skipped: analyzedRows.filter(
        (r) => r.status !== "create" && r.status !== "update"
      ).length,
    };

    return NextResponse.json({
      dryRun,
      mode,
      summary,
      rows: analyzedRows.map((row) => ({
        rowNumber: row.rowNumber,
        sku: row.sku,
        productId: row.productId,
        productName: row.productName,
        currentPrice: row.currentPrice,
        purchasePrice: row.purchasePrice,
        supplier: row.supplier,
        notes: row.notes,
        validFrom: row.validFrom,
        validUntil: row.validUntil,
        status: row.status,
        message: row.message,
      })),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível processar a importação da planilha."
    );
  }
}
