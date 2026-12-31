import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { salesEstimateKey } from "@/lib/break-even-abc";
import { prisma } from "@/lib/prisma";
import { salesEstimatesBatchSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission(["finance:estimates", "finance:manage"]);
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = salesEstimatesBatchSchema.parse(body);

    const deduped = new Map<
      string,
      { productId: number; platformId: number; monthlyQuantity: number }
    >();
    for (const item of data.items) {
      deduped.set(salesEstimateKey(item.productId, item.platformId), item);
    }
    const items = Array.from(deduped.values());

    await prisma.$transaction(
      items.map((item) =>
        prisma.productSalesEstimate.upsert({
          where: {
            productId_platformId: {
              productId: item.productId,
              platformId: item.platformId,
            },
          },
          update: { monthlyQuantity: item.monthlyQuantity },
          create: {
            productId: item.productId,
            platformId: item.platformId,
            monthlyQuantity: item.monthlyQuantity,
          },
        })
      )
    );

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "finance",
      summary: `Atualizou volumes mensais estimados de ${items.length} anúncio(s).`,
      details: { itemCount: items.length },
      request,
    });

    const saved = await prisma.productSalesEstimate.findMany({
      select: { productId: true, platformId: true, monthlyQuantity: true },
    });

    const salesEstimates: Record<string, number> = {};
    for (const row of saved) {
      salesEstimates[salesEstimateKey(row.productId, row.platformId)] =
        row.monthlyQuantity;
    }

    return NextResponse.json({ salesEstimates });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível salvar os volumes mensais estimados."
    );
  }
}
