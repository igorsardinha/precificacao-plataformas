export interface KitSkuSeedItem {
  sku: string;
  quantity: number;
}

export interface KitDimensionSeedItem {
  weight: number;
  width?: number | null;
  length?: number | null;
  height?: number | null;
  costPrice?: number;
  quantity: number;
}

export interface KitTotals {
  totalUnits: number;
  weight: number;
  width: number;
  length: number;
  height: number;
  costPrice: number;
}

function normalizeSkuToken(sku: string): string {
  return sku
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Sugere um novo SKU único de kit a partir dos componentes e quantidades.
 */
export function suggestKitSku(items: readonly KitSkuSeedItem[]): string {
  const valid = items.filter((item) => item.sku.trim() && item.quantity > 0);
  if (valid.length === 0) {
    return "KIT-NOVO";
  }

  if (valid.length === 1) {
    const token = normalizeSkuToken(valid[0].sku) || "PROD";
    const candidate = `KIT-${token}-X${valid[0].quantity}`;
    return candidate.slice(0, 64);
  }

  const parts = valid.map((item) => {
    const token = normalizeSkuToken(item.sku) || "PROD";
    return item.quantity > 1 ? `${item.quantity}X${token}` : token;
  });

  const candidate = `KIT-${parts.join("-")}`;
  return candidate.slice(0, 64);
}

/**
 * Soma custo, peso e calcula dimensões sugeridas (maior largura/comprimento e soma das alturas).
 */
export function calculateKitTotals(
  items: readonly KitDimensionSeedItem[]
): KitTotals {
  let totalUnits = 0;
  let totalWeight = 0;
  let maxWidth = 0;
  let maxLength = 0;
  let totalHeight = 0;
  let totalCost = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    if (qty === 0) continue;

    totalUnits += qty;
    totalWeight += item.weight * qty;
    const itemWidth = item.width ?? 0;
    const itemLength = item.length ?? 0;
    const itemHeight = item.height ?? 0;
    if (itemWidth > maxWidth) maxWidth = itemWidth;
    if (itemLength > maxLength) maxLength = itemLength;
    totalHeight += itemHeight * qty;
    totalCost += (item.costPrice ?? 0) * qty;
  }

  return {
    totalUnits,
    weight: Number(totalWeight.toFixed(3)),
    width: Number(maxWidth.toFixed(2)),
    length: Number(maxLength.toFixed(2)),
    height: Number(totalHeight.toFixed(2)),
    costPrice: Number(totalCost.toFixed(2)),
  };
}
