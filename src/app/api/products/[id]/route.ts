import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { recordPriceCostHistoryEntries } from "@/lib/price-history-server";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";
import { productUpdateSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const PRODUCT_INCLUDE = {
  specialNegotiations: {
    where: { active: true },
    orderBy: { updatedAt: "desc" as const },
    select: {
      purchasePrice: true,
      active: true,
      validFrom: true,
      validUntil: true,
    },
  },
  kitItems: {
    orderBy: { id: "asc" as const },
    include: {
      componentProduct: {
        include: {
          specialNegotiations: {
            where: { active: true },
            orderBy: { updatedAt: "desc" as const },
            select: {
              purchasePrice: true,
              active: true,
              validFrom: true,
              validUntil: true,
            },
          },
        },
      },
    },
  },
  _count: {
    select: { includedInKits: true },
  },
};

function parseProductId(rawId: string): number | null {
  const parsed = Number(rawId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("products:edit");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const productId = parseProductId(id);
    if (!productId) {
      return NextResponse.json(
        { error: "ID de produto inválido." },
        { status: 400 }
      );
    }

    const existing = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        kitItems: { select: { id: true } },
        _count: { select: { includedInKits: true } },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Produto não encontrado." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = productUpdateSchema.parse(body);

    const nextIsKit = data.isKit ?? existing.isKit;

    if (nextIsKit && existing._count.includedInKits > 0) {
      return NextResponse.json(
        {
          error:
            "Este produto faz parte da composição de um kit e não pode ser convertido em kit.",
        },
        { status: 409 }
      );
    }

    if (nextIsKit) {
      if (data.kitItems) {
        if (data.kitItems.length === 0) {
          return NextResponse.json(
            { error: "Adicione pelo menos um produto componente ao kit." },
            { status: 400 }
          );
        }
        const selfRef = data.kitItems.some(
          (item) => item.componentProductId === productId
        );
        if (selfRef) {
          return NextResponse.json(
            { error: "Um kit não pode conter a si mesmo." },
            { status: 400 }
          );
        }

        const componentIds = data.kitItems.map(
          (item) => item.componentProductId
        );
        const components = await prisma.product.findMany({
          where: { id: { in: componentIds } },
          select: { id: true, isKit: true, sku: true },
        });

        if (components.length !== componentIds.length) {
          return NextResponse.json(
            { error: "Um ou mais produtos componentes não foram encontrados." },
            { status: 400 }
          );
        }

        const nestedKit = components.find((c) => c.isKit);
        if (nestedKit) {
          return NextResponse.json(
            {
              error: `O item ${nestedKit.sku} já é um kit. Não é permitido aninhar kit dentro de kit.`,
            },
            { status: 400 }
          );
        }
      } else if (!existing.isKit && existing.kitItems.length === 0) {
        return NextResponse.json(
          { error: "Informe os produtos componentes para converter em kit." },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (!nextIsKit) {
        await tx.kitItem.deleteMany({ where: { kitProductId: productId } });
      } else if (data.kitItems) {
        await tx.kitItem.deleteMany({ where: { kitProductId: productId } });
        await tx.kitItem.createMany({
          data: data.kitItems.map((item) => ({
            kitProductId: productId,
            componentProductId: item.componentProductId,
            quantity: item.quantity,
          })),
        });
      }

      return tx.product.update({
        where: { id: productId },
        data: {
          sku: data.sku,
          ean: data.ean,
          name: data.name,
          brand: data.brand,
          category: data.category,
          supplier: data.supplier,
          weight: data.weight,
          width: data.width,
          length: data.length,
          height: data.height,
          costPrice: data.costPrice,
          competitorPrice: data.competitorPrice,
          minMarginPercent: data.minMarginPercent,
          isKit: nextIsKit,
        },
        include: PRODUCT_INCLUDE,
      });
    });

    if (
      data.costPrice !== undefined &&
      Math.abs(Number(updated.costPrice) - Number(existing.costPrice)) >= 0.005
    ) {
      await recordPriceCostHistoryEntries([
        {
          productId: updated.id,
          eventType: "cost_base",
          previousValue: Number(existing.costPrice),
          newValue: Number(updated.costPrice),
          source: "manual",
          userId: auth.user.id,
          userName: auth.user.name,
        },
      ]);
    }

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "product",
      entityId: updated.id,
      summary: `Atualizou produto ${updated.sku} (${updated.name}).`,
      details: { sku: updated.sku, costPrice: Number(updated.costPrice), isKit: updated.isKit },
      request,
    });

    return NextResponse.json({ product: serializeProduct(updated) });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar o produto.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("products:delete");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const productId = parseProductId(id);
    if (!productId) {
      return NextResponse.json(
        { error: "ID de produto inválido." },
        { status: 400 }
      );
    }

    const usedInKits = await prisma.kitItem.findMany({
      where: { componentProductId: productId },
      include: {
        kitProduct: { select: { sku: true } },
      },
    });

    if (usedInKits.length > 0) {
      const skus = usedInKits.map((k) => k.kitProduct.sku).join(", ");
      return NextResponse.json(
        {
          error: `Este produto compõe o(s) kit(s) ${skus}. Remova-o dos kits antes de excluir.`,
        },
        { status: 409 }
      );
    }

    const deletedProduct = await prisma.product.delete({
      where: { id: productId },
      select: { id: true, sku: true, name: true },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "product",
      entityId: deletedProduct.id,
      summary: `Excluiu produto ${deletedProduct.sku} (${deletedProduct.name}).`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir o produto.");
  }
}
