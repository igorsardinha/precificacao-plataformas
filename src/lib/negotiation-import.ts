import ExcelJS from "exceljs";

export interface ParsedNegotiationRow {
  rowNumber: number;
  sku: string;
  purchasePrice: number | null;
  supplier: string | null;
  notes: string | null;
  validFrom: Date | null;
  validUntil: Date | null;
  parseError: string | null;
}

export interface NegotiationTemplateSampleRow {
  sku: string;
  purchasePrice: number;
  supplier?: string;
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

export function parseCurrencyValue(raw: unknown): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return Number(raw.toFixed(2));
  }

  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();

  if (!cleaned) return null;

  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");

  if (lastComma !== -1 && lastDot !== -1) {
    // O último separador é o decimal (ex: 1.250,50 vs 1,250.50)
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    normalized = cleaned.replace(",", ".");
  }

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }

  return Number(parsed.toFixed(2));
}

export function parseOptionalDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === "") return null;

  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }

  const text = String(raw).trim();
  if (!text) return null;

  // YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (isoMatch) {
    const d = new Date(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T00:00:00.000Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // DD/MM/YYYY
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    const d = new Date(Date.UTC(year, month - 1, day));
    if (
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
    ) {
      return d;
    }
    return null;
  }

  const fallback = new Date(text);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function parseCsvBuffer(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, "");
  const firstNonEmptyLine =
    text
      .split(/\r?\n/)
      .find((line) => line.trim().length > 0) ?? "";

  const semicolonCount = (firstNonEmptyLine.match(/;/g) ?? []).length;
  const commaCount = (firstNonEmptyLine.match(/,/g) ?? []).length;
  const delimiter = semicolonCount >= commaCount && semicolonCount > 0 ? ";" : ",";

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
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

const SKU_HEADERS = new Set([
  "sku",
  "codigo",
  "codigo_produto",
  "cod",
  "ref",
  "referencia",
]);

const PRICE_HEADERS = new Set([
  "preco_de_compra",
  "preco_compra",
  "preco",
  "custo",
  "custo_compra",
  "custo_de_compra",
  "valor",
  "valor_compra",
  "price",
  "purchase_price",
  "cost",
]);

const SUPPLIER_HEADERS = new Set(["fornecedor", "supplier", "origem"]);
const NOTES_HEADERS = new Set([
  "observacoes",
  "observacao",
  "obs",
  "notes",
  "descricao",
]);
const VALID_FROM_HEADERS = new Set([
  "inicio",
  "validade_inicio",
  "data_inicio",
  "vigencia_inicio",
]);
const VALID_UNTIL_HEADERS = new Set([
  "fim",
  "validade_fim",
  "data_fim",
  "vigencia_fim",
]);

interface ColumnIndexMap {
  sku: number;
  purchasePrice: number;
  supplier: number;
  notes: number;
  validFrom: number;
  validUntil: number;
  hasHeader: boolean;
}

function detectColumns(firstRow: unknown[]): ColumnIndexMap {
  const normalized = firstRow.map((cell) => normalizeHeader(String(cell ?? "")));

  const skuIdx = normalized.findIndex((h) => SKU_HEADERS.has(h));
  const priceIdx = normalized.findIndex((h) => PRICE_HEADERS.has(h));

  if (skuIdx !== -1 && priceIdx !== -1) {
    return {
      sku: skuIdx,
      purchasePrice: priceIdx,
      supplier: normalized.findIndex((h) => SUPPLIER_HEADERS.has(h)),
      notes: normalized.findIndex((h) => NOTES_HEADERS.has(h)),
      validFrom: normalized.findIndex((h) => VALID_FROM_HEADERS.has(h)),
      validUntil: normalized.findIndex((h) => VALID_UNTIL_HEADERS.has(h)),
      hasHeader: true,
    };
  }

  // Fallback sem cabeçalho: col 0 = SKU, col 1 = Preço de Compra, col 2 = Fornecedor, col 3 = Obs
  return {
    sku: 0,
    purchasePrice: 1,
    supplier: 2,
    notes: 3,
    validFrom: -1,
    validUntil: -1,
    hasHeader: false,
  };
}

export async function parseNegotiationSpreadsheet(
  buffer: Buffer,
  fileName: string
): Promise<ParsedNegotiationRow[]> {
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
    const secondPrice = parseCurrencyValue(rawRows[0][1]);
    if (!firstCol || secondPrice === null) {
      throw new Error(
        'Não foi possível identificar as colunas "SKU" e "Preco de Compra" no cabeçalho.'
      );
    }
  }

  const startIndex = colMap.hasHeader ? 1 : 0;
  const parsedRows: ParsedNegotiationRow[] = [];

  for (let i = startIndex; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    const rowNumber = i + 1;

    const sku = String(row[colMap.sku] ?? "").trim();
    const rawPrice = row[colMap.purchasePrice];
    const purchasePrice = parseCurrencyValue(rawPrice);

    const supplierRaw =
      colMap.supplier >= 0 ? String(row[colMap.supplier] ?? "").trim() : "";
    const notesRaw =
      colMap.notes >= 0 ? String(row[colMap.notes] ?? "").trim() : "";
    const validFrom =
      colMap.validFrom >= 0 ? parseOptionalDate(row[colMap.validFrom]) : null;
    const validUntil =
      colMap.validUntil >= 0 ? parseOptionalDate(row[colMap.validUntil]) : null;

    let parseError: string | null = null;
    if (!sku) {
      parseError = "SKU em branco.";
    } else if (purchasePrice === null) {
      parseError = "Preço de compra inválido (informe valor maior que zero).";
    } else if (validFrom && validUntil && validUntil < validFrom) {
      parseError = "Data final de vigência menor que a data inicial.";
    }

    parsedRows.push({
      rowNumber,
      sku,
      purchasePrice,
      supplier: supplierRaw || null,
      notes: notesRaw || null,
      validFrom,
      validUntil,
      parseError,
    });
  }

  if (parsedRows.length === 0) {
    throw new Error("Nenhuma linha de dados encontrada abaixo do cabeçalho.");
  }

  return parsedRows;
}

export async function buildNegotiationTemplateXlsx(
  sampleRows: NegotiationTemplateSampleRow[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Condicoes Comerciais");

  sheet.columns = [
    { header: "SKU", key: "sku", width: 20 },
    { header: "Preco de Compra", key: "purchasePrice", width: 18 },
    { header: "Fornecedor", key: "supplier", width: 26 },
    { header: "Observacoes", key: "notes", width: 38 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };

  for (const row of sampleRows) {
    sheet.addRow({
      sku: row.sku,
      purchasePrice: row.purchasePrice,
      supplier: row.supplier ?? "",
      notes: row.notes ?? "",
    });
  }

  sheet.getColumn("purchasePrice").numFmt = "#,##0.00";

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function buildNegotiationTemplateCsv(
  sampleRows: NegotiationTemplateSampleRow[]
): string {
  const lines = ["SKU;Preco de Compra;Fornecedor;Observacoes"];
  for (const row of sampleRows) {
    const formattedPrice = row.purchasePrice.toFixed(2).replace(".", ",");
    const supplier = (row.supplier ?? "").replace(/;/g, ",");
    const notes = (row.notes ?? "").replace(/;/g, ",");
    lines.push(`${row.sku};${formattedPrice};${supplier};${notes}`);
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
