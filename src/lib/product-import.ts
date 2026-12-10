import ExcelJS from "exceljs";
import { parseCsvBuffer } from "./negotiation-import";

export interface ParsedProductRow {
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
  parseError: string | null;
}

export interface ProductTemplateSampleRow {
  sku: string;
  ean?: string;
  name: string;
  brand?: string;
  category?: string;
  supplier?: string;
  costPrice: number;
  competitorPrice?: number | null;
  minMarginPercent?: number | null;
  weight: number;
  width?: number | null;
  length?: number | null;
  height?: number | null;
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

function parseFlexibleNumber(
  raw: unknown,
  decimals: number,
  allowZero: boolean
): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    if (allowZero ? raw < 0 : raw <= 0) return null;
    return Number(raw.toFixed(decimals));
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
  if (!Number.isFinite(parsed)) return null;
  if (allowZero ? parsed < 0 : parsed <= 0) return null;

  return Number(parsed.toFixed(decimals));
}

function parseEanCell(raw: unknown): { value: string | null; error?: string } {
  if (raw === null || raw === undefined) return { value: null };

  let text = "";
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0) {
      return { value: null, error: "EAN inválido." };
    }
    text = raw.toLocaleString("en-US", {
      useGrouping: false,
      maximumFractionDigits: 0,
    });
  } else {
    text = String(raw).trim();
  }

  if (!text) return { value: null };
  if (text.length > 32) {
    return { value: null, error: "EAN deve ter no máximo 32 caracteres." };
  }
  if (!/^[0-9A-Za-z-]+$/.test(text)) {
    return {
      value: null,
      error: "EAN deve conter apenas dígitos, letras ou hífen.",
    };
  }
  return { value: text };
}

function cellToScalar(raw: unknown): unknown {
  if (raw && typeof raw === "object" && "result" in raw) {
    return (raw as { result: unknown }).result;
  }
  if (raw && typeof raw === "object" && "text" in raw) {
    return (raw as { text: unknown }).text;
  }
  return raw;
}

function detectProductColumns(headerCells: unknown[]): {
  hasHeader: boolean;
  sku: number;
  ean: number;
  name: number;
  brand: number;
  category: number;
  supplier: number;
  costPrice: number;
  competitorPrice: number;
  minMarginPercent: number;
  weight: number;
  width: number;
  length: number;
  height: number;
} {
  const normalized = headerCells.map((c) => normalizeHeader(String(c ?? "")));

  const skuIdx = normalized.findIndex((h) =>
    ["sku", "codigo", "cod", "cod_sku", "codigo_sku"].includes(h)
  );
  const eanIdx = normalized.findIndex((h) =>
    ["ean", "gtin", "ean13", "codigo_barras", "codigo_de_barras", "cod_barras"].includes(h)
  );
  const nameIdx = normalized.findIndex((h) =>
    ["nome", "produto", "nome_do_produto", "descricao", "item"].includes(h)
  );
  const brandIdx = normalized.findIndex((h) =>
    ["marca", "brand", "fabricante"].includes(h)
  );
  const categoryIdx = normalized.findIndex((h) =>
    ["categoria", "category", "grupo", "departamento"].includes(h)
  );
  const supplierIdx = normalized.findIndex((h) =>
    ["fornecedor", "supplier", "distribuidor"].includes(h)
  );
  const costIdx = normalized.findIndex((h) =>
    [
      "preco_de_custo",
      "preco_custo",
      "custo",
      "custo_base",
      "valor_custo",
      "cost_price",
    ].includes(h)
  );
  const competitorIdx = normalized.findIndex((h) =>
    [
      "preco_concorrente",
      "preco_do_concorrente",
      "concorrente",
      "preco_mercado",
      "competitor_price",
    ].includes(h)
  );
  const minMarginIdx = normalized.findIndex((h) =>
    [
      "margem_minima",
      "margem_min",
      "min_margin",
      "margem_minima_percent",
    ].includes(h)
  );
  const weightIdx = normalized.findIndex((h) =>
    ["peso", "peso_kg", "weight", "peso_bruto"].includes(h)
  );
  const widthIdx = normalized.findIndex((h) =>
    ["largura", "largura_cm", "width"].includes(h)
  );
  const lengthIdx = normalized.findIndex((h) =>
    ["comprimento", "comprimento_cm", "length", "profundidade"].includes(h)
  );
  const heightIdx = normalized.findIndex((h) =>
    ["altura", "altura_cm", "height"].includes(h)
  );

  if (skuIdx !== -1 && (nameIdx !== -1 || weightIdx !== -1)) {
    return {
      hasHeader: true,
      sku: skuIdx,
      ean: eanIdx,
      name: nameIdx,
      brand: brandIdx,
      category: categoryIdx,
      supplier: supplierIdx,
      costPrice: costIdx,
      competitorPrice: competitorIdx,
      minMarginPercent: minMarginIdx,
      weight: weightIdx,
      width: widthIdx,
      length: lengthIdx,
      height: heightIdx,
    };
  }

  return {
    hasHeader: false,
    sku: 0,
    ean: 1,
    name: 2,
    brand: -1,
    category: -1,
    supplier: -1,
    costPrice: 3,
    competitorPrice: -1,
    minMarginPercent: -1,
    weight: 4,
    width: 5,
    length: 6,
    height: 7,
  };
}

export async function parseProductSpreadsheet(
  buffer: Buffer,
  fileName: string
): Promise<ParsedProductRow[]> {
  const lower = fileName.toLowerCase();
  let matrix: unknown[][] = [];

  if (lower.endsWith(".csv")) {
    matrix = parseCsvBuffer(buffer.toString("utf8"));
  } else if (lower.endsWith(".xlsx")) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]
    );
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new Error("A planilha não possui nenhuma aba.");
    }
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const rawValues = Array.isArray(row.values) ? row.values.slice(1) : [];
      matrix.push(rawValues.map(cellToScalar));
    });
  } else {
    throw new Error("Formato inválido. Envie um arquivo .xlsx ou .csv.");
  }

  if (matrix.length === 0) {
    throw new Error("A planilha está vazia.");
  }

  const columns = detectProductColumns(matrix[0] ?? []);
  const startIndex = columns.hasHeader ? 1 : 0;

  if (columns.hasHeader && columns.name === -1) {
    throw new Error(
      "Coluna de Nome do produto não encontrada. Use o modelo padrão."
    );
  }
  if (columns.hasHeader && columns.weight === -1) {
    throw new Error(
      "Coluna de Peso (kg) é obrigatória. Use o modelo padrão."
    );
  }

  const parsedRows: ParsedProductRow[] = [];

  for (let i = startIndex; i < matrix.length; i += 1) {
    const row = matrix[i] ?? [];
    const hasAnyValue = row.some(
      (cell) => cell !== null && cell !== undefined && String(cell).trim() !== ""
    );
    if (!hasAnyValue) continue;

    const rawSku = String(row[columns.sku] ?? "").trim();
    const eanResult =
      columns.ean !== -1 ? parseEanCell(row[columns.ean]) : { value: null };
    const rawName =
      columns.name !== -1 ? String(row[columns.name] ?? "").trim() : "";

    const parseOptionalText = (colIdx: number, maxLen: number): string | null => {
      if (colIdx === -1) return null;
      const val = String(row[colIdx] ?? "").trim();
      return val ? val.slice(0, maxLen) : null;
    };

    const brand = parseOptionalText(columns.brand, 80);
    const category = parseOptionalText(columns.category, 80);
    const supplier = parseOptionalText(columns.supplier, 120);

    const rawCost = columns.costPrice !== -1 ? row[columns.costPrice] : 0;
    const costMissing =
      rawCost === null || rawCost === undefined || String(rawCost).trim() === "";
    const parsedCost = costMissing
      ? 0
      : parseFlexibleNumber(rawCost, 2, true);

    const parsedWeight = parseFlexibleNumber(row[columns.weight], 3, false);

    const parseOptionalMeasure = (
      colIdx: number,
      label: string
    ): { value: number | null; error?: string } => {
      if (colIdx === -1) return { value: null };
      const cell = row[colIdx];
      if (cell === null || cell === undefined || String(cell).trim() === "") {
        return { value: null };
      }
      const parsed = parseFlexibleNumber(cell, 2, false);
      if (parsed === null) {
        return { value: null, error: `${label} deve ser > 0.` };
      }
      return { value: parsed };
    };

    const competitorResult = parseOptionalMeasure(
      columns.competitorPrice,
      "Preço concorrente (R$)"
    );

    const minMarginResult = (() => {
      if (columns.minMarginPercent === -1) return { value: null as number | null };
      const cell = row[columns.minMarginPercent];
      if (cell === null || cell === undefined || String(cell).trim() === "") {
        return { value: null as number | null };
      }
      const parsed = parseFlexibleNumber(cell, 2, true);
      if (parsed === null || parsed > 100) {
        return {
          value: null as number | null,
          error: "Margem mínima (%) deve estar entre 0 e 100.",
        };
      }
      return { value: parsed };
    })();

    const widthResult = parseOptionalMeasure(columns.width, "Largura (cm)");
    const lengthResult = parseOptionalMeasure(
      columns.length,
      "Comprimento (cm)"
    );
    const heightResult = parseOptionalMeasure(columns.height, "Altura (cm)");

    const errors: string[] = [];
    if (!rawSku) errors.push("SKU obrigatório.");
    else if (rawSku.length > 64) errors.push("SKU acima de 64 caracteres.");
    if (eanResult.error) errors.push(eanResult.error);
    if (rawName.length < 2) errors.push("Nome deve ter ao menos 2 caracteres.");
    else if (rawName.length > 160) errors.push("Nome acima de 160 caracteres.");
    if (parsedCost === null) errors.push("Preço de custo inválido.");
    if (competitorResult.error) errors.push(competitorResult.error);
    if (minMarginResult.error) errors.push(minMarginResult.error);
    if (parsedWeight === null) errors.push("Peso (kg) deve ser > 0.");
    if (widthResult.error) errors.push(widthResult.error);
    if (lengthResult.error) errors.push(lengthResult.error);
    if (heightResult.error) errors.push(heightResult.error);

    parsedRows.push({
      rowNumber: i + 1,
      sku: rawSku,
      ean: eanResult.value,
      name: rawName,
      brand,
      category,
      supplier,
      costPrice: parsedCost ?? 0,
      competitorPrice: competitorResult.value,
      minMarginPercent: minMarginResult.value,
      weight: parsedWeight,
      width: widthResult.value,
      length: lengthResult.value,
      height: heightResult.value,
      parseError: errors.length > 0 ? errors.join(" ") : null,
    });
  }

  return parsedRows;
}

export async function buildProductTemplateXlsx(
  sampleRows: ProductTemplateSampleRow[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Produtos");

  sheet.columns = [
    { header: "SKU", key: "sku", width: 20 },
    { header: "EAN", key: "ean", width: 18 },
    { header: "Nome", key: "name", width: 38 },
    { header: "Preco de Custo", key: "costPrice", width: 16 },
    { header: "Peso (kg)", key: "weight", width: 14 },
    { header: "Largura (cm)", key: "width", width: 14 },
    { header: "Comprimento (cm)", key: "length", width: 18 },
    { header: "Altura (cm)", key: "height", width: 14 },
    { header: "Marca", key: "brand", width: 20 },
    { header: "Categoria", key: "category", width: 22 },
    { header: "Fornecedor", key: "supplier", width: 24 },
    { header: "Preco Concorrente", key: "competitorPrice", width: 18 },
    { header: "Margem Minima (%)", key: "minMarginPercent", width: 18 },
  ];

  sheet.getRow(1).font = { bold: true };
  sheet.getColumn("sku").numFmt = "@";
  sheet.getColumn("ean").numFmt = "@";
  sheet.getColumn("costPrice").numFmt = "#,##0.00";
  sheet.getColumn("weight").numFmt = "0.000";
  sheet.getColumn("width").numFmt = "0.00";
  sheet.getColumn("length").numFmt = "0.00";
  sheet.getColumn("height").numFmt = "0.00";
  sheet.getColumn("competitorPrice").numFmt = "#,##0.00";
  sheet.getColumn("minMarginPercent").numFmt = "0.00";

  for (const row of sampleRows) {
    sheet.addRow({
      sku: row.sku,
      ean: row.ean ?? "",
      name: row.name,
      costPrice: row.costPrice,
      weight: row.weight,
      width: row.width ?? "",
      length: row.length ?? "",
      height: row.height ?? "",
      brand: row.brand ?? "",
      category: row.category ?? "",
      supplier: row.supplier ?? "",
      competitorPrice: row.competitorPrice ?? "",
      minMarginPercent: row.minMarginPercent ?? "",
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function buildProductTemplateCsv(
  sampleRows: ProductTemplateSampleRow[]
): string {
  const lines = [
    "SKU;EAN;Nome;Preco de Custo;Peso (kg);Largura (cm);Comprimento (cm);Altura (cm);Marca;Categoria;Fornecedor;Preco Concorrente;Margem Minima (%)",
  ];
  for (const row of sampleRows) {
    const cleanName = row.name.replace(/;/g, ",");
    const cleanEan = (row.ean ?? "").replace(/;/g, "");
    const cleanBrand = (row.brand ?? "").replace(/;/g, ",");
    const cleanCategory = (row.category ?? "").replace(/;/g, ",");
    const cleanSupplier = (row.supplier ?? "").replace(/;/g, ",");
    const cost = row.costPrice.toFixed(2).replace(".", ",");
    const weight = row.weight.toFixed(3).replace(".", ",");
    const width =
      row.width !== null && row.width !== undefined
        ? row.width.toFixed(2).replace(".", ",")
        : "";
    const length =
      row.length !== null && row.length !== undefined
        ? row.length.toFixed(2).replace(".", ",")
        : "";
    const height =
      row.height !== null && row.height !== undefined
        ? row.height.toFixed(2).replace(".", ",")
        : "";
    const comp =
      row.competitorPrice !== null && row.competitorPrice !== undefined
        ? row.competitorPrice.toFixed(2).replace(".", ",")
        : "";
    const minMargin =
      row.minMarginPercent !== null && row.minMarginPercent !== undefined
        ? row.minMarginPercent.toFixed(2).replace(".", ",")
        : "";
    lines.push(
      `${row.sku};${cleanEan};${cleanName};${cost};${weight};${width};${length};${height};${cleanBrand};${cleanCategory};${cleanSupplier};${comp};${minMargin}`
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
