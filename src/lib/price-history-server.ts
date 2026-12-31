import {
  computeHistoryDelta,
  type PriceCostHistoryDTO,
  type PriceHistoryEventType,
} from "./price-history";
import { prisma } from "./prisma";

export interface RecordPriceHistoryInput {
  productId: number;
  platformId?: number | null;
  eventType: PriceHistoryEventType;
  previousValue: number | null;
  newValue: number;
  source?: string;
  notes?: string | null;
  userId?: string | null;
  userName?: string | null;
}

export async function recordPriceCostHistoryEntries(
  entries: readonly RecordPriceHistoryInput[]
): Promise<void> {
  if (entries.length === 0) return;

  const data = entries
    .filter((item) => {
      if (!Number.isFinite(item.newValue)) return false;
      if (item.previousValue === null) return true;
      return Math.abs(item.newValue - item.previousValue) >= 0.005;
    })
    .map((item) => {
      const { deltaValue, deltaPercent } = computeHistoryDelta(
        item.previousValue,
        item.newValue
      );
      return {
        productId: item.productId,
        platformId: item.platformId ?? null,
        eventType: item.eventType,
        previousValue: item.previousValue,
        newValue: item.newValue,
        deltaValue,
        deltaPercent,
        source: item.source ?? "manual",
        notes: item.notes ?? null,
        userId: item.userId ?? null,
        userName: item.userName ?? null,
      };
    });

  if (data.length === 0) return;

  try {
    await prisma.priceCostHistory.createMany({ data });
  } catch (error) {
    // Nunca interrompe a operação principal caso a migration ainda não tenha sido aplicada.
    console.warn("PriceCostHistory write skipped:", error);
  }
}

export function serializePriceCostHistory(row: {
  id: number;
  productId: number;
  platformId: number | null;
  eventType: string;
  previousValue: unknown;
  newValue: unknown;
  deltaValue: unknown;
  deltaPercent: unknown;
  source: string;
  notes: string | null;
  userId: string | null;
  userName: string | null;
  createdAt: Date;
  product: { sku: string; name: string };
  platform: { name: string; color: string } | null;
}): PriceCostHistoryDTO {
  const normalizedType: PriceHistoryEventType =
    row.eventType === "negotiation" || row.eventType === "sale_price"
      ? row.eventType
      : "cost_base";

  return {
    id: row.id,
    productId: row.productId,
    sku: row.product.sku,
    productName: row.product.name,
    platformId: row.platformId,
    platformName: row.platform?.name ?? null,
    platformColor: row.platform?.color ?? null,
    eventType: normalizedType,
    previousValue:
      row.previousValue !== null && row.previousValue !== undefined
        ? Number(row.previousValue)
        : null,
    newValue: Number(row.newValue),
    deltaValue:
      row.deltaValue !== null && row.deltaValue !== undefined
        ? Number(row.deltaValue)
        : null,
    deltaPercent:
      row.deltaPercent !== null && row.deltaPercent !== undefined
        ? Number(row.deltaPercent)
        : null,
    source: row.source,
    notes: row.notes,
    userId: row.userId,
    userName: row.userName,
    createdAt: row.createdAt.toISOString(),
  };
}
