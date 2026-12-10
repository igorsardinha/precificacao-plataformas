import { prisma } from "./prisma";
import { serializeProduct, type ProductDTO } from "./serializers";

export const PRODUCT_FULL_INCLUDE = {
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

export async function loadSerializedProductsMap(
  productIds?: number[]
): Promise<Map<number, ProductDTO>> {
  const rows = await prisma.product.findMany({
    where:
      productIds && productIds.length > 0
        ? { id: { in: productIds } }
        : undefined,
    include: PRODUCT_FULL_INCLUDE,
  });

  const map = new Map<number, ProductDTO>();
  for (const row of rows) {
    const dto = serializeProduct(row);
    map.set(dto.id, dto);
  }
  return map;
}
