import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { computeWeightedAverageCost } from "@/lib/inventory";
import {
  parseInventorySpreadsheet,
  type InventoryImportMode,
} from "@/lib/inventory-import";
import {
  ensureDefaultWarehouse,
  loadInventorySnapshot,
} from "@/lib/inventory-server";
import { prisma } from "@/lib/prisma";
import { getSystemParameters } from "@/lib/system-parameters";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

type InventoryImportRowStatus =
  | "apply"
  | "unchanged"
  | "kit_skipped"
  | "not_found"
  | "invalid"
  | "duplicate_in_file";

interface AnalyzedInventoryRow {
  rowNumber: number;
  sku: string;
  productId: number | null;
  productName: string | null;
  warehouseId: number | null;
  warehouseName: string | null;
  currentOnHand: number | null;
  newOnHand: number | null;
  delta: number | null;
  currentMinStock: number | null;
  newMinStock: number | null;
  currentSafetyBuffer: number | null;
  newSafetyBuffer: number | null;
  unitCost: number | null;
  newAverageCost: number | null;
  notes: string | null;
  status: InventoryImportRowStatus;
  message: string;
  _rawQuantity: number | null;
}

function normalizeLookupKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("inventory:import");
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

    const formData = await request.formData();
    const file = formData.get("file");
    const dryRun = formData.get("dryRun") === "true";
    const mode: InventoryImportMode =
      formData.get("mode") === "add_purchase" ? "add_purchase" : "set_balance";
    const warehouseIdRaw = formData.get("warehouseId");
    const referenceRaw =
      typeof formData.get("reference") === "string"
        ? String(formData.get("reference")).trim()
        : "";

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
      parsedRows = await parseInventorySpreadsheet(buffer, file.name);
    } catch (parseErr) {
      return NextResponse.json(
        {
          error:
            parseErr instanceof Error
              ? parseErr.message
              : "Não foi possível ler a planilha de estoque.",
        },
        { status: 400 }
      );
    }

    const defaultWarehouse = await ensureDefaultWarehouse();

    const [warehouses, products, balances] = await Promise.all([
      prisma.warehouse.findMany({
        where: { active: true },
        orderBy: [{ isDefault: "desc" }, { id: "asc" }],
        select: { id: true, name: true, slug: true },
      }),
      prisma.product.findMany({
        select: { id: true, sku: true, name: true, isKit: true },
      }),
      prisma.stockBalance.findMany({
        select: {
          productId: true,
          warehouseId: true,
          quantityOnHand: true,
          minStock: true,
          safetyBuffer: true,
          averageCost: true,
        },
      }),
    ]);

    let fallbackWarehouse =
      warehouses.find((w) => w.id === defaultWarehouse.id) ?? warehouses[0];
    if (typeof warehouseIdRaw === "string" && warehouseIdRaw.trim() !== "") {
      const requestedId = Number(warehouseIdRaw);
      const foundRequested = warehouses.find((w) => w.id === requestedId);
      if (!foundRequested) {
        return NextResponse.json(
          { error: "Depósito padrão selecionado não encontrado ou inativo." },
          { status: 400 }
        );
      }
      fallbackWarehouse = foundRequested;
    }

    if (!fallbackWarehouse) {
      return NextResponse.json(
        { error: "Nenhum depósito ativo encontrado." },
        { status: 400 }
      );
    }

    const warehouseByKey = new Map<
      string,
      { id: number; name: string; slug: string }
    >();
    for (const wh of warehouses) {
      warehouseByKey.set(wh.slug.trim().toLowerCase(), wh);
      warehouseByKey.set(normalizeLookupKey(wh.name), wh);
    }

    const productBySkuLower = new Map(
      products.map((p) => [p.sku.trim().toLowerCase(), p])
    );

    const balanceByKey = new Map(
      balances.map((b) => [`${b.productId}:${b.warehouseId}`, b])
    );

    const seenKeys = new Set<string>();
    const analyzedRows: AnalyzedInventoryRow[] = parsedRows.map((row) => {
      const normalizedSku = row.sku.trim().toLowerCase();

      if (row.parseError || row.quantity === null) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          productId: null,
          productName: null,
          warehouseId: null,
          warehouseName: row.warehouse,
          currentOnHand: null,
          newOnHand: null,
          delta: null,
          currentMinStock: null,
          newMinStock: row.minStock,
          currentSafetyBuffer: null,
          newSafetyBuffer: row.safetyBuffer,
          unitCost: row.unitCost,
          newAverageCost: null,
          notes: row.notes,
          status: "invalid",
          message: row.parseError ?? "Dados inválidos na linha.",
          _rawQuantity: row.quantity,
        };
      }

      if (mode === "add_purchase" && row.quantity <= 0) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          productId: null,
          productName: null,
          warehouseId: null,
          warehouseName: row.warehouse,
          currentOnHand: null,
          newOnHand: null,
          delta: null,
          currentMinStock: null,
          newMinStock: row.minStock,
          currentSafetyBuffer: null,
          newSafetyBuffer: row.safetyBuffer,
          unitCost: row.unitCost,
          newAverageCost: null,
          notes: row.notes,
          status: "invalid",
          message:
            "No modo Somar Entrada, informe quantidade maior que zero.",
          _rawQuantity: row.quantity,
        };
      }

      const resolvedWarehouse = row.warehouse
        ? warehouseByKey.get(normalizeLookupKey(row.warehouse)) ??
          warehouseByKey.get(row.warehouse.trim().toLowerCase()) ??
          null
        : fallbackWarehouse;

      if (!resolvedWarehouse) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          productId: null,
          productName: null,
          warehouseId: null,
          warehouseName: row.warehouse,
          currentOnHand: null,
          newOnHand: null,
          delta: null,
          currentMinStock: null,
          newMinStock: row.minStock,
          currentSafetyBuffer: null,
          newSafetyBuffer: row.safetyBuffer,
          unitCost: row.unitCost,
          newAverageCost: null,
          notes: row.notes,
          status: "invalid",
          message: `Depósito "${row.warehouse}" não encontrado ou inativo.`,
          _rawQuantity: row.quantity,
        };
      }

      const dedupeKey = `${normalizedSku}:${resolvedWarehouse.id}`;
      if (seenKeys.has(dedupeKey)) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          productId: null,
          productName: null,
          warehouseId: resolvedWarehouse.id,
          warehouseName: resolvedWarehouse.name,
          currentOnHand: null,
          newOnHand: null,
          delta: null,
          currentMinStock: null,
          newMinStock: row.minStock,
          currentSafetyBuffer: null,
          newSafetyBuffer: row.safetyBuffer,
          unitCost: row.unitCost,
          newAverageCost: null,
          notes: row.notes,
          status: "duplicate_in_file",
          message:
            "SKU e depósito duplicados nesta planilha (linha ignorada para evitar conflito).",
          _rawQuantity: row.quantity,
        };
      }
      seenKeys.add(dedupeKey);

      const matchedProduct = productBySkuLower.get(normalizedSku);
      if (!matchedProduct) {
        return {
          rowNumber: row.rowNumber,
          sku: row.sku,
          productId: null,
          productName: null,
          warehouseId: resolvedWarehouse.id,
          warehouseName: resolvedWarehouse.name,
          currentOnHand: null,
          newOnHand: null,
          delta: null,
          currentMinStock: null,
          newMinStock: row.minStock,
          currentSafetyBuffer: null,
          newSafetyBuffer: row.safetyBuffer,
          unitCost: row.unitCost,
          newAverageCost: null,
          notes: row.notes,
          status: "not_found",
          message: "SKU não cadastrado no catálogo de produtos.",
          _rawQuantity: row.quantity,
        };
      }

      if (matchedProduct.isKit) {
        return {
          rowNumber: row.rowNumber,
          sku: matchedProduct.sku,
          productId: matchedProduct.id,
          productName: matchedProduct.name,
          warehouseId: resolvedWarehouse.id,
          warehouseName: resolvedWarehouse.name,
          currentOnHand: null,
          newOnHand: null,
          delta: null,
          currentMinStock: null,
          newMinStock: null,
          currentSafetyBuffer: null,
          newSafetyBuffer: null,
          unitCost: row.unitCost,
          newAverageCost: null,
          notes: row.notes,
          status: "kit_skipped",
          message:
            "SKU é um Kit (saldo calculado automaticamente pelos componentes).",
          _rawQuantity: row.quantity,
        };
      }

      const existing = balanceByKey.get(
        `${matchedProduct.id}:${resolvedWarehouse.id}`
      );
      const currentOnHand = existing?.quantityOnHand ?? 0;
      const currentMinStock = existing?.minStock ?? sysParams.defaultMinStock;
      const currentSafetyBuffer =
        existing?.safetyBuffer ?? sysParams.defaultSafetyBuffer;
      const currentAvgCost =
        existing?.averageCost !== null && existing?.averageCost !== undefined
          ? Number(existing.averageCost)
          : null;

      const newOnHand =
        mode === "add_purchase"
          ? currentOnHand + row.quantity
          : row.quantity;
      const delta = newOnHand - currentOnHand;
      const newMinStock =
        row.minStock !== null ? row.minStock : currentMinStock;
      const newSafetyBuffer =
        row.safetyBuffer !== null ? row.safetyBuffer : currentSafetyBuffer;

      let newAverageCost = currentAvgCost;
      if (row.unitCost !== null) {
        newAverageCost =
          mode === "add_purchase"
            ? computeWeightedAverageCost(
                currentOnHand,
                currentAvgCost,
                row.quantity,
                row.unitCost
              )
            : row.unitCost;
      }

      const costChanged =
        row.unitCost !== null && newAverageCost !== currentAvgCost;
      const hasChange =
        delta !== 0 ||
        newMinStock !== currentMinStock ||
        newSafetyBuffer !== currentSafetyBuffer ||
        costChanged ||
        !existing;

      if (!hasChange && mode === "set_balance") {
        return {
          rowNumber: row.rowNumber,
          sku: matchedProduct.sku,
          productId: matchedProduct.id,
          productName: matchedProduct.name,
          warehouseId: resolvedWarehouse.id,
          warehouseName: resolvedWarehouse.name,
          currentOnHand,
          newOnHand,
          delta,
          currentMinStock,
          newMinStock,
          currentSafetyBuffer,
          newSafetyBuffer,
          unitCost: row.unitCost,
          newAverageCost,
          notes: row.notes,
          status: "unchanged",
          message: "Saldo e parâmetros já estão iguais ao cadastro atual.",
          _rawQuantity: row.quantity,
        };
      }

      return {
        rowNumber: row.rowNumber,
        sku: matchedProduct.sku,
        productId: matchedProduct.id,
        productName: matchedProduct.name,
        warehouseId: resolvedWarehouse.id,
        warehouseName: resolvedWarehouse.name,
        currentOnHand,
        newOnHand,
        delta,
        currentMinStock,
        newMinStock,
        currentSafetyBuffer,
        newSafetyBuffer,
        unitCost: row.unitCost,
        newAverageCost,
        notes: row.notes,
        status: "apply",
        message:
          mode === "add_purchase"
            ? `Somará +${row.quantity} un. (Kardex Entrada).`
            : delta === 0
              ? "Atualizará parâmetros/custo do saldo."
              : `Ajustará saldo (${currentOnHand} → ${newOnHand}).`,
        _rawQuantity: row.quantity,
      };
    });

    const batchReference = (
      referenceRaw || `IMPORT:${file.name.slice(0, 80)}`
    ).slice(0, 120);

    let applied = 0;
    let movementsCreated = 0;
    let snapshot: Awaited<ReturnType<typeof loadInventorySnapshot>> | undefined;

    if (!dryRun) {
      const actionable = analyzedRows.filter(
        (r) =>
          r.status === "apply" &&
          r.productId !== null &&
          r.warehouseId !== null &&
          r.newOnHand !== null &&
          r.currentOnHand !== null &&
          r.delta !== null
      );

      if (actionable.length > 0) {
        await prisma.$transaction(
          async (tx) => {
            for (const item of actionable) {
              await tx.stockBalance.upsert({
                where: {
                  productId_warehouseId: {
                    productId: item.productId!,
                    warehouseId: item.warehouseId!,
                  },
                },
                update: {
                  quantityOnHand: item.newOnHand!,
                  minStock: item.newMinStock ?? 0,
                  safetyBuffer: item.newSafetyBuffer ?? 0,
                  averageCost: item.newAverageCost,
                },
                create: {
                  productId: item.productId!,
                  warehouseId: item.warehouseId!,
                  quantityOnHand: item.newOnHand!,
                  quantityReserved: 0,
                  minStock: item.newMinStock ?? sysParams.defaultMinStock,
                  safetyBuffer:
                    item.newSafetyBuffer ?? sysParams.defaultSafetyBuffer,
                  averageCost: item.newAverageCost,
                },
              });
              applied += 1;

              if (
                sysParams.autoUpdateCostWithCmp &&
                mode === "add_purchase" &&
                item.unitCost !== null
              ) {
                await tx.product.update({
                  where: { id: item.productId! },
                  data: {
                    costPrice: item.newAverageCost ?? item.unitCost,
                  },
                });
              }

              if (item.delta !== 0) {
                await tx.stockMovement.create({
                  data: {
                    productId: item.productId!,
                    warehouseId: item.warehouseId!,
                    type: mode === "add_purchase" ? "PURCHASE_IN" : "ADJUSTMENT",
                    quantityDelta: item.delta!,
                    previousBalance: item.currentOnHand!,
                    newBalance: item.newOnHand!,
                    unitCost: item.unitCost,
                    reference: batchReference,
                    notes:
                      item.notes ??
                      (mode === "add_purchase"
                        ? "Importação em lote (Entrada)"
                        : "Importação em lote (Inventário)"),
                    userId: auth.user.id,
                    userName: auth.user.name,
                  },
                });
                movementsCreated += 1;
              }
            }
          },
          { timeout: 30000 }
        );

        await recordAuditLog({
          userId: auth.user.id,
          userName: auth.user.name,
          userEmail: auth.user.email,
          action: "IMPORT",
          entity: "inventory",
          summary: `Importou planilha de estoque (${applied} SKU(s) atualizado(s), modo ${mode === "add_purchase" ? "Entrada" : "Inventário"}).`,
          details: {
            mode,
            reference: batchReference,
            applied,
            movementsCreated,
            total: analyzedRows.length,
          },
          request,
        });
      }

      snapshot = await loadInventorySnapshot();
    }

    const summary = {
      total: analyzedRows.length,
      validApply: analyzedRows.filter((r) => r.status === "apply").length,
      unchanged: analyzedRows.filter((r) => r.status === "unchanged").length,
      kitSkipped: analyzedRows.filter((r) => r.status === "kit_skipped").length,
      notFound: analyzedRows.filter((r) => r.status === "not_found").length,
      invalid: analyzedRows.filter((r) => r.status === "invalid").length,
      duplicateInFile: analyzedRows.filter(
        (r) => r.status === "duplicate_in_file"
      ).length,
      applied,
      movementsCreated,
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
        warehouseId: row.warehouseId,
        warehouseName: row.warehouseName,
        currentOnHand: row.currentOnHand,
        newOnHand: row.newOnHand,
        delta: row.delta,
        currentMinStock: row.currentMinStock,
        newMinStock: row.newMinStock,
        currentSafetyBuffer: row.currentSafetyBuffer,
        newSafetyBuffer: row.newSafetyBuffer,
        unitCost: row.unitCost,
        newAverageCost: row.newAverageCost,
        notes: row.notes,
        status: row.status,
        message: row.message,
      })),
      ...(snapshot ? { snapshot } : {}),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível processar a importação da planilha de estoque."
    );
  }
}
