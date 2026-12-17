import ExcelJS from "exceljs";
import { parseCsvBuffer, parseCurrencyValue } from "./negotiation-import";

export type InventoryImportMode = "set_balance" | "add_purchase";

export interface ParsedInventoryRow {
  rowNumber: number;
  sku: string;
  quantity: number | null;
  warehouse: string | null;
  minStock: number | null;
  safetyBuffer: number | null;
  unitCost: number | null;
  notes: string | null;
  parseError: string | null;
}

export interface InventoryTemplateSampleRow {
  sku: string;
  quantity: number;
  warehouse?: string;
  minStock?: number;
  safetyBuffer?: number;
  unitCost?: number | null;
  notes?: string;
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function unwrapExcelCellValue(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value;
  if (typeof value === "object") {
    if ("result" in value) {
      return value.result ?? "";
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text;
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("");
    }
    if ("hyperlink" in value && "text" in value) {
      return value.text;
    }
  }
  return value;
}

export function parseNonNegativeInteger(raw: unknown): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0 || !Number.isInteger(raw)) {
      return null;
    }
    return raw;
  }

  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/\s+/g, "").trim();
  if (!cleaned) return null;

  // Aceita inteiro puro ("10") ou inteiro com decimais zero ("10.0" / "10,00")
  if (/^\d+$/.test(cleaned)) {
    const parsed = Number(cleaned);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }

  const normalized = cleaned.replace(",", ".");
  if (/^\d+\.0+$/.test(normalized)) {
    const parsed = Number(normalized);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }

  return null;
}

function isEmptyCell(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  if (typeof raw === "string") return raw.trim() === "";
  return false;
}

const SKU_HEADERS = new Set([
  "sku",
  "codigo",
  "codigo_produto",
  "cod",
  "ref",
  "referencia",
]);

const QUANTITY_HEADERS = new Set([
  "quantidade",
  "qtd",
  "qtde",
  "estoque",
  "saldo",
  "saldo_fisico",
  "fisico",
  "quantity",
  "stock",
  "qty",
  "on_hand",
]);

const WAREHOUSE_HEADERS = new Set([
  "deposito",
  "armazem",
  "local",
  "warehouse",
  "estoque_local",
]);

const MIN_STOCK_HEADERS = new Set([
  "estoque_minimo",
  "minimo",
  "min_stock",
  "min",
  "qtd_minima",
]);

const BUFFER_HEADERS = new Set([
  "buffer",
  "buffer_seguranca",
  "seguranca",
  "safety_buffer",
  "reserva_seguranca",
]);

const UNIT_COST_HEADERS = new Set([
  "custo",
  "custo_unitario",
  "custo_medio",
  "preco_compra",
  "unit_cost",
  "cost",
]);

const NOTES_HEADERS = new Set([
  "observacoes",
  "observacao",
  "obs",
  "notes",
  "referencia_lote",
]);

interface InventoryColumnIndexMap {
  sku: number;
  quantity: number;
  warehouse: number;
  minStock: number;
  safetyBuffer: number;
  unitCost: number;
  notes: number;
  hasHeader: boolean;
}

function detectColumns(firstRow: unknown[]): InventoryColumnIndexMap {
  const normalized = firstRow.map((cell) => normalizeHeader(String(cell ?? "")));

  const skuIdx = normalized.findIndex((h) => SKU_HEADERS.has(h));
  const quantityIdx = normalized.findIndex((h) => QUANTITY_HEADERS.has(h));

  if (skuIdx !== -1 && quantityIdx !== -1) {
    return {
      sku: skuIdx,
      quantity: quantityIdx,
      warehouse: normalized.findIndex((h) => WAREHOUSE_HEADERS.has(h)),
      minStock: normalized.findIndex((h) => MIN_STOCK_HEADERS.has(h)),
      safetyBuffer: normalized.findIndex((h) => BUFFER_HEADERS.has(h)),
      unitCost: normalized.findIndex((h) => UNIT_COST_HEADERS.has(h)),
      notes: normalized.findIndex((h) => NOTES_HEADERS.has(h)),
      hasHeader: true,
    };
  }

  return {
    sku: 0,
    quantity: 1,
    warehouse: 2,
    minStock: 3,
    safetyBuffer: 4,
    unitCost: 5,
    notes: 6,
    hasHeader: false,
  };
}

export async function parseInventorySpreadsheet(
  buffer: Buffer,
  fileName: string
): Promise<ParsedInventoryRow[]> {
  const lowerName = fileName.toLowerCase();
  let rawRows: unknown[][] = [];

  if (lowerName.endsWith(".csv")) {
    rawRows = parseCsvBuffer(buffer.toString("utf-8"));
  } else if (lowerName.endsWith(".xlsx")) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new Error("A planilha não possui nenhuma aba.");
    }

    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: unknown[] = [];
      for (let col = 1; col <= row.cellCount; col += 1) {
        cells.push(unwrapExcelCellValue(row.getCell(col).value));
      }
      if (cells.some((cell) => String(cell ?? "").trim().length > 0)) {
        rawRows.push(cells);
      }
    });
  } else {
    throw new Error("Formato inválido. Envie uma planilha .xlsx ou .csv.");
  }

  if (rawRows.length === 0) {
    throw new Error("A planilha enviada está vazia.");
  }

  const colMap = detectColumns(rawRows[0]);
  if (!colMap.hasHeader) {
    const firstCol = String(rawRows[0][0] ?? "").trim();
    const secondQty = parseNonNegativeInteger(rawRows[0][1]);
    if (!firstCol || secondQty === null) {
      throw new Error(
        'Não foi possível identificar as colunas "SKU" e "Quantidade" no cabeçalho.'
      );
    }
  }

  const startIndex = colMap.hasHeader ? 1 : 0;
  const parsedRows: ParsedInventoryRow[] = [];

  for (let i = startIndex; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    const rowNumber = i + 1;

    const sku = String(row[colMap.sku] ?? "").trim();
    const rawQty = row[colMap.quantity];
    const quantity = parseNonNegativeInteger(rawQty);

    const warehouseRaw =
      colMap.warehouse >= 0 ? String(row[colMap.warehouse] ?? "").trim() : "";

    const rawMinStock = colMap.minStock >= 0 ? row[colMap.minStock] : undefined;
    const minStockEmpty = isEmptyCell(rawMinStock);
    const minStock = minStockEmpty ? null : parseNonNegativeInteger(rawMinStock);

    const rawBuffer =
      colMap.safetyBuffer >= 0 ? row[colMap.safetyBuffer] : undefined;
    const bufferEmpty = isEmptyCell(rawBuffer);
    const safetyBuffer = bufferEmpty ? null : parseNonNegativeInteger(rawBuffer);

    const rawUnitCost = colMap.unitCost >= 0 ? row[colMap.unitCost] : undefined;
    const unitCostEmpty = isEmptyCell(rawUnitCost);
    const unitCost = unitCostEmpty ? null : parseCurrencyValue(rawUnitCost);

    const notesRaw =
      colMap.notes >= 0 ? String(row[colMap.notes] ?? "").trim() : "";

    let parseError: string | null = null;
    if (!sku) {
      parseError = "SKU em branco.";
    } else if (quantity === null) {
      parseError =
        "Quantidade inválida (informe número inteiro maior ou igual a zero).";
    } else if (!minStockEmpty && minStock === null) {
      parseError = "Estoque mínimo inválido.";
    } else if (!bufferEmpty && safetyBuffer === null) {
      parseError = "Buffer de segurança inválido.";
    } else if (!unitCostEmpty && unitCost === null) {
      parseError = "Custo unitário inválido.";
    }

    parsedRows.push({
      rowNumber,
      sku,
      quantity,
      warehouse: warehouseRaw || null,
      minStock,
      safetyBuffer,
      unitCost,
      notes: notesRaw || null,
      parseError,
    });
  }

  if (parsedRows.length === 0) {
    throw new Error("Nenhuma linha de dados encontrada abaixo do cabeçalho.");
  }

  return parsedRows;
}

export async function buildInventoryTemplateXlsx(
  sampleRows: InventoryTemplateSampleRow[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Estoque");

  sheet.columns = [
    { header: "SKU", key: "sku", width: 20 },
    { header: "Quantidade", key: "quantity", width: 14 },
    { header: "Deposito", key: "warehouse", width: 24 },
    { header: "Estoque Minimo", key: "minStock", width: 16 },
    { header: "Buffer Seguranca", key: "safetyBuffer", width: 18 },
    { header: "Custo Unitario", key: "unitCost", width: 16 },
    { header: "Observacoes", key: "notes", width: 34 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };

  for (const row of sampleRows) {
    sheet.addRow({
      sku: row.sku,
      quantity: row.quantity,
      warehouse: row.warehouse ?? "",
      minStock: row.minStock ?? "",
      safetyBuffer: row.safetyBuffer ?? "",
      unitCost:
        row.unitCost !== null && row.unitCost !== undefined ? row.unitCost : "",
      notes: row.notes ?? "",
    });
  }

  sheet.getColumn("quantity").numFmt = "#,##0";
  sheet.getColumn("minStock").numFmt = "#,##0";
  sheet.getColumn("safetyBuffer").numFmt = "#,##0";
  sheet.getColumn("unitCost").numFmt = "#,##0.00";

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function buildInventoryTemplateCsv(
  sampleRows: InventoryTemplateSampleRow[]
): string {
  const lines = [
    "SKU;Quantidade;Deposito;Estoque Minimo;Buffer Seguranca;Custo Unitario;Observacoes",
  ];
  for (const row of sampleRows) {
    const warehouse = (row.warehouse ?? "").replace(/;/g, ",");
    const minStock = row.minStock !== undefined ? String(row.minStock) : "";
    const safetyBuffer =
      row.safetyBuffer !== undefined ? String(row.safetyBuffer) : "";
    const unitCost =
      row.unitCost !== null && row.unitCost !== undefined
        ? row.unitCost.toFixed(2).replace(".", ",")
        : "";
    const notes = (row.notes ?? "").replace(/;/g, ",");
    lines.push(
      `${row.sku};${row.quantity};${warehouse};${minStock};${safetyBuffer};${unitCost};${notes}`
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
