import crypto from "node:crypto";

export type StockCountStatus = "open" | "finished" | "applied" | "cancelled";

export interface StockCountItemDTO {
  id: number;
  productId: number;
  sku: string;
  ean: string | null;
  name: string;
  countedQuantity: number;
  scannedCode: string | null;
  scanCount: number;
  lastScannedAt: string;
}

export interface StockCountSessionDTO {
  id: number;
  warehouseId: number;
  warehouseName: string;
  title: string;
  status: StockCountStatus;
  expiresAt: string;
  isExpired: boolean;
  notes: string | null;
  createdByUserName: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  appliedAt: string | null;
  appliedByUserName: string | null;
  createdAt: string;
  updatedAt: string;
  totalSkus: number;
  totalUnits: number;
  mobilePath: string | null;
}

export interface StockCountReconciliationRowDTO {
  productId: number;
  sku: string;
  ean: string | null;
  name: string;
  systemQuantity: number;
  countedQuantity: number;
  difference: number;
  status: "matched" | "surplus" | "shortage";
  wasCounted: boolean;
  scanCount: number;
}

export interface StockCountReconciliationSummaryDTO {
  totalCountedSkus: number;
  totalCountedUnits: number;
  divergentSkus: number;
  surplusUnits: number;
  shortageUnits: number;
  uncountedWithStockCount: number;
}

export const STOCK_COUNT_STATUS_LABELS: Record<StockCountStatus, string> = {
  open: "Aguardando celular",
  finished: "Finalizada — Pronta para recuperar",
  applied: "Aplicada ao estoque",
  cancelled: "Cancelada",
};

export function hashStockCountToken(token: string): string {
  return crypto.createHash("sha256").update(token.trim()).digest("hex");
}

export function generateStockCountToken(): {
  token: string;
  tokenHash: string;
} {
  const token = crypto.randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashStockCountToken(token),
  };
}

export function isMobileUserAgent(
  userAgent?: string | null,
  secChUaMobile?: string | null
): boolean {
  if (secChUaMobile?.trim() === "?1") {
    return true;
  }
  if (!userAgent) {
    return false;
  }
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    userAgent
  );
}

function stripLeadingZeros(value: string): string {
  const stripped = value.replace(/^0+/, "");
  return stripped || "0";
}

export function matchScannedBarcodeToProduct<
  T extends { id: number; sku: string; ean: string | null },
>(
  rawCode: string,
  products: readonly T[]
): { product: T; matchedBy: "ean" | "sku" } | null {
  const trimmed = rawCode.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const normalizedDigits = /^\d+$/.test(trimmed)
    ? stripLeadingZeros(trimmed)
    : null;

  // 1. EAN exato
  for (const product of products) {
    if (product.ean && product.ean.trim().toLowerCase() === lower) {
      return { product, matchedBy: "ean" };
    }
  }

  // 2. EAN numérico normalizado sem zeros à esquerda (ex.: UPC-A 12 <-> EAN-13 13 dígitos)
  if (normalizedDigits) {
    for (const product of products) {
      if (product.ean) {
        const productEan = product.ean.trim();
        if (
          /^\d+$/.test(productEan) &&
          stripLeadingZeros(productEan) === normalizedDigits
        ) {
          return { product, matchedBy: "ean" };
        }
      }
    }
  }

  // 3. SKU exato (case-insensitive)
  for (const product of products) {
    if (product.sku.trim().toLowerCase() === lower) {
      return { product, matchedBy: "sku" };
    }
  }

  return null;
}

export function normalizeStockCountStatus(
  raw?: string | null
): StockCountStatus {
  if (
    raw === "open" ||
    raw === "finished" ||
    raw === "applied" ||
    raw === "cancelled"
  ) {
    return raw;
  }
  return "open";
}

export function buildStockCountReconciliation(params: {
  countedItems: ReadonlyArray<{
    productId: number;
    countedQuantity: number;
    scanCount?: number;
  }>;
  warehouseBalances: ReadonlyMap<number, number>;
  allNonKitProducts: ReadonlyArray<{
    id: number;
    sku: string;
    ean: string | null;
    name: string;
  }>;
  zeroUncounted: boolean;
  overrides?: ReadonlyMap<number, number>;
}): {
  rows: StockCountReconciliationRowDTO[];
  summary: StockCountReconciliationSummaryDTO;
} {
  const {
    countedItems,
    warehouseBalances,
    allNonKitProducts,
    zeroUncounted,
    overrides,
  } = params;

  const countedByProductId = new Map<
    number,
    { countedQuantity: number; scanCount: number }
  >();

  for (const item of countedItems) {
    countedByProductId.set(item.productId, {
      countedQuantity: Math.max(0, Math.floor(item.countedQuantity)),
      scanCount: Math.max(0, Math.floor(item.scanCount ?? 1)),
    });
  }

  const rows: StockCountReconciliationRowDTO[] = [];
  let totalCountedSkus = 0;
  let totalCountedUnits = 0;
  let divergentSkus = 0;
  let surplusUnits = 0;
  let shortageUnits = 0;
  let uncountedWithStockCount = 0;

  for (const product of allNonKitProducts) {
    const systemQuantity = warehouseBalances.get(product.id) ?? 0;
    const countedEntry = countedByProductId.get(product.id);
    const hasOverride = overrides?.has(product.id) ?? false;
    const wasCounted = Boolean(countedEntry);

    if (!wasCounted && !hasOverride) {
      if (systemQuantity > 0) {
        uncountedWithStockCount += 1;
        if (zeroUncounted) {
          const difference = -systemQuantity;
          divergentSkus += 1;
          shortageUnits += systemQuantity;
          rows.push({
            productId: product.id,
            sku: product.sku,
            ean: product.ean,
            name: product.name,
            systemQuantity,
            countedQuantity: 0,
            difference,
            status: "shortage",
            wasCounted: false,
            scanCount: 0,
          });
        }
      }
      continue;
    }

    const rawCounted = hasOverride
      ? overrides!.get(product.id)!
      : (countedEntry?.countedQuantity ?? 0);
    const countedQuantity = Math.max(0, Math.floor(rawCounted));
    const difference = countedQuantity - systemQuantity;
    const status: "matched" | "surplus" | "shortage" =
      difference === 0 ? "matched" : difference > 0 ? "surplus" : "shortage";

    totalCountedSkus += 1;
    totalCountedUnits += countedQuantity;
    if (difference !== 0) {
      divergentSkus += 1;
      if (difference > 0) surplusUnits += difference;
      else shortageUnits += Math.abs(difference);
    }

    rows.push({
      productId: product.id,
      sku: product.sku,
      ean: product.ean,
      name: product.name,
      systemQuantity,
      countedQuantity,
      difference,
      status,
      wasCounted,
      scanCount: countedEntry?.scanCount ?? 0,
    });
  }

  rows.sort((a, b) => {
    if (a.wasCounted !== b.wasCounted) return a.wasCounted ? -1 : 1;
    if (a.difference !== 0 && b.difference === 0) return -1;
    if (a.difference === 0 && b.difference !== 0) return 1;
    return a.sku.localeCompare(b.sku, "pt-BR");
  });

  return {
    rows,
    summary: {
      totalCountedSkus,
      totalCountedUnits,
      divergentSkus,
      surplusUnits,
      shortageUnits,
      uncountedWithStockCount,
    },
  };
}
