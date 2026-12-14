import { Prisma } from "@prisma/client";

export const DEFAULT_BATCH_CHUNK_SIZE = 250;

/**
 * Divide uma lista em lotes de tamanho máximo fixo para manter
 * comandos SQL em massa dentro dos limites de parâmetros do PostgreSQL.
 */
export function chunkArray<T>(
  items: readonly T[],
  chunkSize = DEFAULT_BATCH_CHUNK_SIZE
): T[][] {
  if (items.length === 0) return [];
  const safeSize =
    Number.isFinite(chunkSize) && chunkSize >= 1 ? Math.floor(chunkSize) : 1;

  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

export interface ProductPlatformPriceBatchItem {
  productId: number;
  salePrice: number;
  customFreight?: number | null;
  offerOptionalFreeShipping: boolean;
}

/**
 * Sincroniza preços por plataforma em lote (1 DELETE para preços zerados
 * e 1 INSERT ... ON CONFLICT DO UPDATE por chunk de 250 registros).
 */
export async function syncProductPlatformPricesBatch(
  tx: Prisma.TransactionClient,
  params: {
    platformId: number;
    shippingTableId: number | null;
    feeTableId?: number | null;
    items: readonly ProductPlatformPriceBatchItem[];
  }
): Promise<void> {
  const { platformId, shippingTableId, items } = params;
  const feeTableId = params.feeTableId ?? null;
  if (items.length === 0) return;

  const deduped = new Map<number, ProductPlatformPriceBatchItem>();
  for (const item of items) {
    deduped.set(item.productId, item);
  }

  const deleteProductIds: number[] = [];
  const upsertItems: ProductPlatformPriceBatchItem[] = [];

  for (const item of deduped.values()) {
    if (item.salePrice <= 0) {
      deleteProductIds.push(item.productId);
    } else {
      upsertItems.push(item);
    }
  }

  if (deleteProductIds.length > 0) {
    await tx.productPlatformPrice.deleteMany({
      where: {
        platformId,
        productId: { in: deleteProductIds },
      },
    });
  }

  for (const chunk of chunkArray(upsertItems, DEFAULT_BATCH_CHUNK_SIZE)) {
    const values = chunk.map(
      (item) =>
        Prisma.sql`(
          ${item.productId}::integer,
          ${platformId}::integer,
          ${shippingTableId}::integer,
          ${feeTableId}::integer,
          ${item.salePrice}::numeric(10, 2),
          ${item.customFreight ?? null}::numeric(10, 2),
          ${item.offerOptionalFreeShipping}::boolean,
          NOW(),
          NOW()
        )`
    );

    await tx.$executeRaw(Prisma.sql`
      INSERT INTO "ProductPlatformPrice" (
        "productId",
        "platformId",
        "shippingTableId",
        "feeTableId",
        "salePrice",
        "customFreight",
        "offerOptionalFreeShipping",
        "createdAt",
        "updatedAt"
      )
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("productId", "platformId")
      DO UPDATE SET
        "shippingTableId" = EXCLUDED."shippingTableId",
        "feeTableId" = EXCLUDED."feeTableId",
        "salePrice" = EXCLUDED."salePrice",
        "customFreight" = EXCLUDED."customFreight",
        "offerOptionalFreeShipping" = EXCLUDED."offerOptionalFreeShipping",
        "updatedAt" = NOW()
    `);
  }
}

export interface ProductBulkUpdateItem {
  id: number;
  ean: string | null;
  name: string;
  brand: string | null;
  category: string | null;
  supplier: string | null;
  costPrice: number;
  competitorPrice: number | null;
  minMarginPercent: number | null;
  weight: number;
  width: number | null;
  length: number | null;
  height: number | null;
}

/**
 * Atualiza produtos em massa com um único UPDATE ... FROM (VALUES ...) por lote.
 */
export async function bulkUpdateProducts(
  tx: Prisma.TransactionClient,
  items: readonly ProductBulkUpdateItem[]
): Promise<void> {
  if (items.length === 0) return;

  for (const chunk of chunkArray(items, DEFAULT_BATCH_CHUNK_SIZE)) {
    const values = chunk.map(
      (item) =>
        Prisma.sql`(
          ${item.id}::integer,
          ${item.ean}::text,
          ${item.name}::text,
          ${item.brand}::text,
          ${item.category}::text,
          ${item.supplier}::text,
          ${item.costPrice}::numeric(10, 2),
          ${item.competitorPrice}::numeric(10, 2),
          ${item.minMarginPercent}::numeric(6, 2),
          ${item.weight}::numeric(10, 3),
          ${item.width}::numeric(10, 2),
          ${item.length}::numeric(10, 2),
          ${item.height}::numeric(10, 2)
        )`
    );

    await tx.$executeRaw(Prisma.sql`
      UPDATE "Product" AS p
      SET
        "ean" = v."ean",
        "name" = v."name",
        "brand" = v."brand",
        "category" = v."category",
        "supplier" = v."supplier",
        "costPrice" = v."costPrice",
        "competitorPrice" = v."competitorPrice",
        "minMarginPercent" = v."minMarginPercent",
        "weight" = v."weight",
        "width" = v."width",
        "length" = v."length",
        "height" = v."height",
        "updatedAt" = NOW()
      FROM (VALUES ${Prisma.join(values)}) AS v(
        "id", "ean", "name", "brand", "category", "supplier", "costPrice", "competitorPrice", "minMarginPercent", "weight", "width", "length", "height"
      )
      WHERE p."id" = v."id"
    `);
  }
}

export interface SpecialNegotiationBulkUpdateItem {
  id: number;
  purchasePrice: number;
  supplier: string | null;
  notes: string | null;
  validFrom: Date | null;
  validUntil: Date | null;
  source: string;
}

/**
 * Atualiza condições comerciais em massa com um único UPDATE ... FROM (VALUES ...) por lote.
 */
export async function bulkUpdateSpecialNegotiations(
  tx: Prisma.TransactionClient,
  items: readonly SpecialNegotiationBulkUpdateItem[]
): Promise<void> {
  if (items.length === 0) return;

  for (const chunk of chunkArray(items, DEFAULT_BATCH_CHUNK_SIZE)) {
    const values = chunk.map(
      (item) =>
        Prisma.sql`(
          ${item.id}::integer,
          ${item.purchasePrice}::numeric(10, 2),
          ${item.supplier}::text,
          ${item.notes}::text,
          ${item.validFrom}::timestamp(3),
          ${item.validUntil}::timestamp(3),
          ${item.source}::text
        )`
    );

    await tx.$executeRaw(Prisma.sql`
      UPDATE "SpecialNegotiation" AS s
      SET
        "purchasePrice" = v."purchasePrice",
        "supplier" = v."supplier",
        "notes" = v."notes",
        "validFrom" = v."validFrom",
        "validUntil" = v."validUntil",
        "source" = v."source",
        "updatedAt" = NOW()
      FROM (VALUES ${Prisma.join(values)}) AS v(
        "id", "purchasePrice", "supplier", "notes", "validFrom", "validUntil", "source"
      )
      WHERE s."id" = v."id"
    `);
  }
}
