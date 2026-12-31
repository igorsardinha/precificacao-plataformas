export type PriceHistoryEventType = "cost_base" | "negotiation" | "sale_price";

export interface PriceCostHistoryDTO {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  platformId: number | null;
  platformName: string | null;
  platformColor: string | null;
  eventType: PriceHistoryEventType;
  previousValue: number | null;
  newValue: number;
  deltaValue: number | null;
  deltaPercent: number | null;
  source: string;
  notes: string | null;
  userId: string | null;
  userName: string | null;
  createdAt: string;
}

export interface PriceHistorySummary {
  totalEvents: number;
  costIncreases: number;
  costDecreases: number;
  priceChanges: number;
  negotiationCount: number;
  costVariationPercent: number | null;
}

export interface PriceHistoryChartPoint {
  id: number;
  createdAt: string;
  label: string;
  eventType: PriceHistoryEventType;
  value: number;
  platformName: string | null;
}

export const PRICE_HISTORY_EVENT_LABELS: Record<PriceHistoryEventType, string> = {
  cost_base: "Custo Base",
  negotiation: "Condição Comercial",
  sale_price: "Preço de Venda",
};

export const PRICE_HISTORY_SOURCE_LABELS: Record<string, string> = {
  manual: "Cadastro Manual",
  import: "Importação",
  calculator: "Calculadora",
  negotiation: "Condição Comercial",
};

function round2(value: number): number {
  return Number((Math.round(value * 100) / 100).toFixed(2));
}

export function computeHistoryDelta(
  previousValue: number | null,
  newValue: number
): { deltaValue: number | null; deltaPercent: number | null } {
  if (previousValue === null || !Number.isFinite(previousValue)) {
    return { deltaValue: null, deltaPercent: null };
  }
  const prev = round2(previousValue);
  const next = round2(newValue);
  const deltaValue = round2(next - prev);
  const deltaPercent = prev > 0 ? round2((deltaValue / prev) * 100) : null;
  return { deltaValue, deltaPercent };
}

export function buildPriceHistorySummary(
  entries: readonly PriceCostHistoryDTO[]
): PriceHistorySummary {
  let costIncreases = 0;
  let costDecreases = 0;
  let priceChanges = 0;
  let negotiationCount = 0;

  const costEntries = [...entries]
    .filter((e) => e.eventType === "cost_base" || e.eventType === "negotiation")
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  for (const entry of entries) {
    if (entry.eventType === "negotiation") {
      negotiationCount += 1;
    }
    if (entry.eventType === "sale_price") {
      priceChanges += 1;
    }
    if (entry.eventType === "cost_base" || entry.eventType === "negotiation") {
      if (entry.deltaValue !== null && entry.deltaValue > 0.004) {
        costIncreases += 1;
      } else if (entry.deltaValue !== null && entry.deltaValue < -0.004) {
        costDecreases += 1;
      }
    }
  }

  let costVariationPercent: number | null = null;
  if (costEntries.length >= 2) {
    const first = costEntries[0].newValue;
    const last = costEntries[costEntries.length - 1].newValue;
    if (first > 0) {
      costVariationPercent = round2(((last - first) / first) * 100);
    }
  }

  return {
    totalEvents: entries.length,
    costIncreases,
    costDecreases,
    priceChanges,
    negotiationCount,
    costVariationPercent,
  };
}

export function buildPriceHistoryChartPoints(
  entries: readonly PriceCostHistoryDTO[]
): {
  costPoints: PriceHistoryChartPoint[];
  salePoints: PriceHistoryChartPoint[];
} {
  const sorted = [...entries].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)
  );

  const costPoints: PriceHistoryChartPoint[] = [];
  const salePoints: PriceHistoryChartPoint[] = [];

  for (const entry of sorted) {
    const datePart = entry.createdAt.slice(5, 10).split("-").reverse().join("/");
    const point: PriceHistoryChartPoint = {
      id: entry.id,
      createdAt: entry.createdAt,
      label: datePart || entry.createdAt.slice(0, 10),
      eventType: entry.eventType,
      value: round2(entry.newValue),
      platformName: entry.platformName,
    };

    if (entry.eventType === "sale_price") {
      salePoints.push(point);
    } else {
      costPoints.push(point);
    }
  }

  return { costPoints, salePoints };
}
