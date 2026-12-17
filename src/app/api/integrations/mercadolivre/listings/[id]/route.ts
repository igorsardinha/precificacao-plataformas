import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mlListingLinkSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("integrations:manage");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const listingId = Number(id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      return NextResponse.json(
        { error: "ID do anúncio inválido." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const data = mlListingLinkSchema.parse(body);

    const existing = await prisma.productMarketplaceListing.findUnique({
      where: { id: listingId },
      select: { id: true, externalItemId: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Anúncio não encontrado." },
        { status: 404 }
      );
    }

    if (data.productId !== null) {
      const product = await prisma.product.findUnique({
        where: { id: data.productId },
        select: { id: true },
      });
      if (!product) {
        return NextResponse.json(
          { error: "Produto selecionado não encontrado." },
          { status: 404 }
        );
      }
    }

    const updated = await prisma.productMarketplaceListing.update({
      where: { id: listingId },
      data: { productId: data.productId },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "integration",
      entityId: updated.id,
      summary: `Vinculou anúncio ${updated.externalItemId} ao produto #${data.productId ?? "nenhum"}.`,
      request,
    });

    return NextResponse.json({
      listing: {
        id: updated.id,
        productId: updated.productId,
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível atualizar o vínculo do anúncio."
    );
  }
}
