import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { ML_PROVIDER_KEY } from "@/lib/mercadolivre-api";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const payload = await request.json().catch(() => null);
    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ ok: true });
    }

    const topic = typeof payload.topic === "string" ? payload.topic : "unknown";
    const resource =
      typeof payload.resource === "string" ? payload.resource : "";
    const sellerId =
      payload.user_id !== undefined && payload.user_id !== null
        ? String(payload.user_id)
        : "";

    if (!sellerId) {
      return NextResponse.json({ ok: true });
    }

    const connection = await prisma.marketplaceConnection.findUnique({
      where: { provider: ML_PROVIDER_KEY },
      select: { id: true, sellerId: true, active: true },
    });

    if (connection && connection.active && connection.sellerId === sellerId) {
      await recordAuditLog({
        userName: "Webhook Mercado Livre",
        action: "UPDATE",
        entity: "integration",
        entityId: connection.id,
        summary: `Webhook ML recebido (${topic}): ${resource}`,
        details: { topic, resource, sellerId },
        request,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("ML webhook handler error:", error);
    return NextResponse.json({ ok: true });
  }
}
