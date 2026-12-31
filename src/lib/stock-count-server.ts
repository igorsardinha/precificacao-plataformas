import type { Prisma } from "@prisma/client";
import { decryptSecret } from "./crypto-tokens";
import { prisma } from "./prisma";
import {
  hashStockCountToken,
  normalizeStockCountStatus,
  type StockCountItemDTO,
  type StockCountSessionDTO,
} from "./stock-count";

export const STOCK_COUNT_SESSION_INCLUDE = {
  warehouse: {
    select: { id: true, name: true },
  },
  items: {
    orderBy: [{ lastScannedAt: "desc" as const }, { id: "desc" as const }],
    include: {
      product: {
        select: { id: true, sku: true, ean: true, name: true },
      },
    },
  },
} satisfies Prisma.StockCountSessionInclude;

export type StockCountSessionWithRelations = Prisma.StockCountSessionGetPayload<{
  include: typeof STOCK_COUNT_SESSION_INCLUDE;
}>;

export function resolveRequestOrigin(request: Request): string {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto =
    request.headers.get("x-forwarded-proto") ||
    (host?.includes("localhost") || host?.startsWith("127.") ? "http" : "https");
  if (host) {
    return `${proto}://${host}`.replace(/\/$/, "");
  }
  return new URL(request.url).origin.replace(/\/$/, "");
}

export function serializeStockCountItem(
  item: StockCountSessionWithRelations["items"][number]
): StockCountItemDTO {
  return {
    id: item.id,
    productId: item.productId,
    sku: item.product.sku,
    ean: item.product.ean,
    name: item.product.name,
    countedQuantity: item.countedQuantity,
    scannedCode: item.scannedCode,
    scanCount: item.scanCount,
    lastScannedAt: item.lastScannedAt.toISOString(),
  };
}

export function serializeStockCountSession(
  raw: StockCountSessionWithRelations,
  now = new Date()
): StockCountSessionDTO {
  const status = normalizeStockCountStatus(raw.status);
  const isExpired = raw.expiresAt <= now;
  const totalSkus = raw.items.length;
  const totalUnits = raw.items.reduce((sum, item) => sum + item.countedQuantity, 0);

  let mobilePath: string | null = null;
  if (status === "open" && !isExpired && raw.tokenEncrypted) {
    try {
      const plainToken = decryptSecret(raw.tokenEncrypted);
      if (plainToken) {
        mobilePath = `/contagem/${plainToken}`;
      }
    } catch {
      mobilePath = null;
    }
  }

  return {
    id: raw.id,
    warehouseId: raw.warehouseId,
    warehouseName: raw.warehouse.name,
    title: raw.title,
    status,
    expiresAt: raw.expiresAt.toISOString(),
    isExpired,
    notes: raw.notes,
    createdByUserName: raw.createdByUserName,
    startedAt: raw.startedAt?.toISOString() ?? null,
    finishedAt: raw.finishedAt?.toISOString() ?? null,
    appliedAt: raw.appliedAt?.toISOString() ?? null,
    appliedByUserName: raw.appliedByUserName,
    createdAt: raw.createdAt.toISOString(),
    updatedAt: raw.updatedAt.toISOString(),
    totalSkus,
    totalUnits,
    mobilePath,
  };
}

export async function loadStockCountSessions(): Promise<StockCountSessionDTO[]> {
  const rawSessions = await prisma.stockCountSession.findMany({
    take: 30,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: STOCK_COUNT_SESSION_INCLUDE,
  });

  const now = new Date();
  return rawSessions.map((session) => serializeStockCountSession(session, now));
}

export async function resolveStockCountByToken(
  token: string
): Promise<StockCountSessionWithRelations | null> {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length < 16) {
    return null;
  }

  const tokenHash = hashStockCountToken(trimmed);
  return prisma.stockCountSession.findUnique({
    where: { tokenHash },
    include: STOCK_COUNT_SESSION_INCLUDE,
  });
}
