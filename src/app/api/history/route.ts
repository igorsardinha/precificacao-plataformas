import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { buildPriceHistorySummary } from "@/lib/price-history";
import { serializePriceCostHistory } from "@/lib/price-history-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("history:view");
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const productIdRaw = Number(searchParams.get("productId"));
    const platformIdRaw = Number(searchParams.get("platformId"));
    const eventTypeParam = searchParams.get("eventType") ?? "all";
    const daysParam = searchParams.get("days") ?? "90";
    const limitRaw = Number(searchParams.get("limit"));
    const limit =
      Number.isInteger(limitRaw) && limitRaw >= 1
        ? Math.min(500, limitRaw)
        : 200;

    const where: Prisma.PriceCostHistoryWhereInput = {};
    if (Number.isInteger(productIdRaw) && productIdRaw > 0) {
      where.productId = productIdRaw;
    }
    if (Number.isInteger(platformIdRaw) && platformIdRaw > 0) {
      where.platformId = platformIdRaw;
    }
    if (
      eventTypeParam === "cost_base" ||
      eventTypeParam === "negotiation" ||
      eventTypeParam === "sale_price"
    ) {
      where.eventType = eventTypeParam;
    }

    if (daysParam !== "all") {
      const days = Number(daysParam);
      if ([30, 90, 180, 365].includes(days)) {
        const since = new Date(Date.now() - days * 86_400_000);
        where.createdAt = { gte: since };
      }
    }

    try {
      const rows = await prisma.priceCostHistory.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        include: {
          product: { select: { sku: true, name: true } },
          platform: { select: { name: true, color: true } },
        },
      });

      const entries = rows.map(serializePriceCostHistory);
      return NextResponse.json({
        entries,
        summary: buildPriceHistorySummary(entries),
        tableReady: true,
      });
    } catch (dbErr) {
      console.warn("PriceCostHistory read fallback:", dbErr);
      return NextResponse.json({
        entries: [],
        summary: buildPriceHistorySummary([]),
        tableReady: false,
      });
    }
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar o histórico de custos e preços."
    );
  }
}
