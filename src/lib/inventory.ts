import type { ProductDTO } from "./serializers";

export type WarehouseType = "own" | "ml_full" | "shopee_full" | "third_party";

export type StockMovementType =
  | "PURCHASE_IN"
  | "SALE_OUT"
  | "KIT_DEDUCTION"
  | "ADJUSTMENT"
  | "RESERVE"
  | "RELEASE"
  | "TRANSFER_OUT"
  | "TRANSFER_IN";

export type StockHealthStatus = "out_of_stock" | "low_stock" | "healthy";

export interface WarehouseDTO {
  id: number;
  name: string;
  slug: string;
  type: WarehouseType;
  isDefault: boolean;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockBalanceDTO {
  id: number;
  productId: number;
  warehouseId: number;
  quantityOnHand: number;
  quantityReserved: number;
  availableQuantity: number;
  channelAvailableQuantity: number;
  minStock: number;
  safetyBuffer: number;
  averageCost: number | null;
  updatedAt: string;
}

export interface StockMovementDTO {
  id: number;
  productId: number;
  productSku: string;
  productName: string;
  warehouseId: number;
  warehouseName: string;
  type: StockMovementType;
  quantityDelta: number;
  previousBalance: number;
  newBalance: number;
  unitCost: number | null;
  reference: string | null;
  notes: string | null;
  userName: string | null;
  createdAt: string;
}

export interface ProductStockSummaryDTO {
  productId: number;
  sku: string;
  ean: string | null;
  name: string;
  isKit: boolean;
  effectiveCostPrice: number;
  onHand: number;
  reserved: number;
  available: number;
  channelAvailable: number;
  minStock: number;
  safetyBuffer: number;
  averageCost: number | null;
  inventoryValue: number;
  status: StockHealthStatus;
  limitingComponentSku: string | null;
}

export const WAREHOUSE_TYPE_LABELS: Record<WarehouseType, string> = {
  own: "Estoque Próprio",
  ml_full: "Mercado Livre Full",
  shopee_full: "Shopee Fulfillment",
  third_party: "Armazém Terceirizado",
};

export const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  PURCHASE_IN: "Entrada / Compra",
  SALE_OUT: "Saída / Venda",
  KIT_DEDUCTION: "Baixa por Venda de Kit",
  ADJUSTMENT: "Ajuste / Inventário",
  RESERVE: "Reserva de Pedido",
  RELEASE: "Liberação de Reserva",
  TRANSFER_OUT: "Transferência (Saída)",
  TRANSFER_IN: "Transferência (Entrada)",
};

export function normalizeWarehouseType(raw?: string | null): WarehouseType {
  if (
    raw === "own" ||
    raw === "ml_full" ||
    raw === "shopee_full" ||
    raw === "third_party"
  ) {
    return raw;
  }
  return "own";
}

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

/**
 * Calcula o estoque disponível de um kit com base no componente limitante:
 * min_i(floor(disponivel_i / qtd_no_kit_i)).
 */
export function computeKitAvailableStock(
  kitItems: ReadonlyArray<{ componentProductId: number; quantity: number }>,
  availableByProductId: Map<number, number>
): { available: number; limitingComponentId: number | null } {
  if (kitItems.length === 0) {
    return { available: 0, limitingComponentId: null };
  }

  let minUnits = Infinity;
  let limitingComponentId: number | null = null;

  for (const item of kitItems) {
    const qtyPerKit = Math.max(1, Math.floor(item.quantity));
    const componentAvailable = Math.max(
      0,
      availableByProductId.get(item.componentProductId) ?? 0
    );
    const possibleKits = Math.floor(componentAvailable / qtyPerKit);
    if (possibleKits < minUnits) {
      minUnits = possibleKits;
      limitingComponentId = item.componentProductId;
    }
  }

  if (!Number.isFinite(minUnits)) {
    return { available: 0, limitingComponentId: null };
  }

  return {
    available: Math.max(0, minUnits),
    limitingComponentId,
  };
}

/**
 * Calcula o Custo Médio Ponderado (CMP) na entrada de mercadoria.
 */
export function computeWeightedAverageCost(
  currentQty: number,
  currentAvgCost: number | null,
  incomingQty: number,
  incomingUnitCost: number
): number {
  const safeIncomingQty = Math.max(0, incomingQty);
  const safeIncomingCost = Math.max(0, incomingUnitCost);
  const safeCurrentQty = Math.max(0, currentQty);
  const baseCost = currentAvgCost !== null ? Math.max(0, currentAvgCost) : 0;

  const totalQty = safeCurrentQty + safeIncomingQty;
  if (totalQty <= 0) {
    return round2(safeIncomingCost);
  }

  const totalValue =
    safeCurrentQty * baseCost + safeIncomingQty * safeIncomingCost;
  return round2(totalValue / totalQty);
}

/**
 * Explode a quantidade vendida de um kit em baixas individuais por componente.
 */
export function buildKitDeductionPlan(
  kitItems: ReadonlyArray<{ componentProductId: number; quantity: number }>,
  kitsSoldQuantity: number
): Array<{ componentProductId: number; quantity: number }> {
  const safeQty = Math.max(0, Math.floor(kitsSoldQuantity));
  if (safeQty === 0) return [];

  const totals = new Map<number, number>();
  for (const item of kitItems) {
    const unitQty = Math.max(1, Math.floor(item.quantity));
    const prev = totals.get(item.componentProductId) ?? 0;
    totals.set(item.componentProductId, prev + unitQty * safeQty);
  }

  return Array.from(totals.entries()).map(([componentProductId, quantity]) => ({
    componentProductId,
    quantity,
  }));
}

export function classifyStockStatus(
  available: number,
  minStock: number
): StockHealthStatus {
  if (available <= 0) {
    return "out_of_stock";
  }
  if (minStock > 0 && available <= minStock) {
    return "low_stock";
  }
  return "healthy";
}

/**
 * Consolida os saldos reais (produtos simples) e virtuais (kits) para exibição e sincronização.
 */
export function computeEffectiveStockSummary(
  products: readonly ProductDTO[],
  balances: readonly StockBalanceDTO[],
  warehouseIdFilter?: number | null
): ProductStockSummaryDTO[] {
  const productById = new Map(products.map((p) => [p.id, p]));
  const filteredBalances = warehouseIdFilter
    ? balances.filter((b) => b.warehouseId === warehouseIdFilter)
    : balances;

  const groupedSimple = new Map<
    number,
    {
      onHand: number;
      reserved: number;
      available: number;
      channelAvailable: number;
      minStock: number;
      safetyBuffer: number;
      weightedValueSum: number;
      weightedQtySum: number;
    }
  >();

  for (const b of filteredBalances) {
    const current = groupedSimple.get(b.productId) ?? {
      onHand: 0,
      reserved: 0,
      available: 0,
      channelAvailable: 0,
      minStock: 0,
      safetyBuffer: 0,
      weightedValueSum: 0,
      weightedQtySum: 0,
    };

    const avail = Math.max(0, b.quantityOnHand - b.quantityReserved);
    const channelAvail = Math.max(0, avail - b.safetyBuffer);

    current.onHand += b.quantityOnHand;
    current.reserved += b.quantityReserved;
    current.available += avail;
    current.channelAvailable += channelAvail;
    current.minStock += b.minStock;
    current.safetyBuffer += b.safetyBuffer;
    if (b.quantityOnHand > 0 && b.averageCost !== null) {
      current.weightedValueSum += b.quantityOnHand * b.averageCost;
      current.weightedQtySum += b.quantityOnHand;
    }
    groupedSimple.set(b.productId, current);
  }

  const simpleAvailableMap = new Map<number, number>();
  const simpleChannelAvailableMap = new Map<number, number>();
  for (const product of products) {
    if (!product.isKit) {
      const agg = groupedSimple.get(product.id);
      simpleAvailableMap.set(product.id, agg?.available ?? 0);
      simpleChannelAvailableMap.set(product.id, agg?.channelAvailable ?? 0);
    }
  }

  return products.map((product) => {
    if (!product.isKit) {
      const agg = groupedSimple.get(product.id);
      const onHand = agg?.onHand ?? 0;
      const reserved = agg?.reserved ?? 0;
      const available = agg?.available ?? 0;
      const channelAvailable = agg?.channelAvailable ?? 0;
      const minStock = agg?.minStock ?? 0;
      const safetyBuffer = agg?.safetyBuffer ?? 0;
      const averageCost =
        agg && agg.weightedQtySum > 0
          ? round2(agg.weightedValueSum / agg.weightedQtySum)
          : null;
      const costUnit = averageCost ?? product.effectiveCostPrice;

      return {
        productId: product.id,
        sku: product.sku,
        ean: product.ean,
        name: product.name,
        isKit: false,
        effectiveCostPrice: product.effectiveCostPrice,
        onHand,
        reserved,
        available,
        channelAvailable,
        minStock,
        safetyBuffer,
        averageCost,
        inventoryValue: round2(Math.max(0, onHand) * Math.max(0, costUnit)),
        status: classifyStockStatus(available, minStock),
        limitingComponentSku: null,
      };
    }

    const kitSpecs = product.kitItems.map((item) => ({
      componentProductId: item.componentProductId,
      quantity: item.quantity,
    }));
    const rawKit = computeKitAvailableStock(kitSpecs, simpleAvailableMap);
    const channelKit = computeKitAvailableStock(
      kitSpecs,
      simpleChannelAvailableMap
    );

    const ownBalance = groupedSimple.get(product.id);
    const minStock = ownBalance?.minStock ?? 0;
    const limitingSku =
      rawKit.limitingComponentId !== null
        ? (productById.get(rawKit.limitingComponentId)?.sku ?? null)
        : null;

    return {
      productId: product.id,
      sku: product.sku,
      ean: product.ean,
      name: product.name,
      isKit: true,
      effectiveCostPrice: product.effectiveCostPrice,
      onHand: rawKit.available,
      reserved: 0,
      available: rawKit.available,
      channelAvailable: channelKit.available,
      minStock,
      safetyBuffer: ownBalance?.safetyBuffer ?? 0,
      averageCost: product.effectiveCostPrice,
      inventoryValue: 0, // Evita dupla contagem com os componentes físicos
      status: classifyStockStatus(rawKit.available, minStock),
      limitingComponentSku: limitingSku,
    };
  });
}
