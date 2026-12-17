import type { Prisma } from "@prisma/client";
import {
  buildKitDeductionPlan,
  computeEffectiveStockSummary,
  computeWeightedAverageCost,
  normalizeWarehouseType,
  type ProductStockSummaryDTO,
  type StockBalanceDTO,
  type StockMovementDTO,
  type StockMovementType,
  type WarehouseDTO,
} from "./inventory";
import { prisma } from "./prisma";
import { loadSerializedProductsMap } from "./product-queries";

export async function ensureDefaultWarehouse() {
  const existingDefault = await prisma.warehouse.findFirst({
    where: { isDefault: true },
    orderBy: { id: "asc" },
  });
  if (existingDefault) {
    return existingDefault;
  }

  const anyWarehouse = await prisma.warehouse.findFirst({
    orderBy: { id: "asc" },
  });
  if (anyWarehouse) {
    return prisma.warehouse.update({
      where: { id: anyWarehouse.id },
      data: { isDefault: true },
    });
  }

  return prisma.warehouse.create({
    data: {
      name: "Estoque Principal",
      slug: "estoque-principal",
      type: "own",
      isDefault: true,
      active: true,
      notes: "Depósito padrão para controle de saldo próprio.",
    },
  });
}

export async function loadInventorySnapshot(warehouseIdFilter?: number | null): Promise<{
  warehouses: WarehouseDTO[];
  balances: StockBalanceDTO[];
  movements: StockMovementDTO[];
  summaries: ProductStockSummaryDTO[];
}> {
  await ensureDefaultWarehouse();

  const [warehousesRaw, productsMap, balancesRaw, movementsRaw] =
    await Promise.all([
      prisma.warehouse.findMany({
        orderBy: [{ isDefault: "desc" }, { active: "desc" }, { name: "asc" }],
      }),
      loadSerializedProductsMap(),
      prisma.stockBalance.findMany({
        orderBy: [{ productId: "asc" }, { warehouseId: "asc" }],
      }),
      prisma.stockMovement.findMany({
        take: 100,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          product: { select: { sku: true, name: true } },
          warehouse: { select: { name: true } },
        },
      }),
    ]);

  const warehouses: WarehouseDTO[] = warehousesRaw.map((w) => ({
    id: w.id,
    name: w.name,
    slug: w.slug,
    type: normalizeWarehouseType(w.type),
    isDefault: w.isDefault,
    active: w.active,
    notes: w.notes,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  }));

  const balances: StockBalanceDTO[] = balancesRaw.map((b) => {
    const avail = Math.max(0, b.quantityOnHand - b.quantityReserved);
    return {
      id: b.id,
      productId: b.productId,
      warehouseId: b.warehouseId,
      quantityOnHand: b.quantityOnHand,
      quantityReserved: b.quantityReserved,
      availableQuantity: avail,
      channelAvailableQuantity: Math.max(0, avail - b.safetyBuffer),
      minStock: b.minStock,
      safetyBuffer: b.safetyBuffer,
      averageCost: b.averageCost !== null ? Number(b.averageCost) : null,
      updatedAt: b.updatedAt.toISOString(),
    };
  });

  const movements: StockMovementDTO[] = movementsRaw.map((m) => ({
    id: m.id,
    productId: m.productId,
    productSku: m.product.sku,
    productName: m.product.name,
    warehouseId: m.warehouseId,
    warehouseName: m.warehouse.name,
    type: m.type as StockMovementType,
    quantityDelta: m.quantityDelta,
    previousBalance: m.previousBalance,
    newBalance: m.newBalance,
    unitCost: m.unitCost !== null ? Number(m.unitCost) : null,
    reference: m.reference,
    notes: m.notes,
    userName: m.userName,
    createdAt: m.createdAt.toISOString(),
  }));

  const products = Array.from(productsMap.values());
  const summaries = computeEffectiveStockSummary(
    products,
    balances,
    warehouseIdFilter
  );

  return {
    warehouses,
    balances,
    movements,
    summaries,
  };
}

export async function applySingleProductMovementTx(
  tx: Prisma.TransactionClient,
  params: {
    productId: number;
    warehouseId: number;
    movementType: StockMovementType;
    onHandDelta: number;
    reservedDelta?: number;
    unitCost?: number | null;
    updateProductCostPrice?: boolean;
    allowNegativeStock?: boolean;
    defaultMinStock?: number;
    defaultSafetyBuffer?: number;
    reference?: string | null;
    notes?: string | null;
    userId?: string | null;
    userName?: string | null;
  }
) {
  const existing = await tx.stockBalance.findUnique({
    where: {
      productId_warehouseId: {
        productId: params.productId,
        warehouseId: params.warehouseId,
      },
    },
  });

  const prevOnHand = existing?.quantityOnHand ?? 0;
  const prevReserved = existing?.quantityReserved ?? 0;
  const prevAvgCost =
    existing?.averageCost !== null && existing?.averageCost !== undefined
      ? Number(existing.averageCost)
      : null;

  const nextOnHand = prevOnHand + params.onHandDelta;
  const nextReserved = Math.max(0, prevReserved + (params.reservedDelta ?? 0));

  if (nextOnHand < 0 && !params.allowNegativeStock) {
    throw new Error(
      `Saldo insuficiente no depósito selecionado (atual: ${prevOnHand}, variação: ${params.onHandDelta}).`
    );
  }

  let nextAvgCost = prevAvgCost;
  if (
    params.movementType === "PURCHASE_IN" &&
    params.onHandDelta > 0 &&
    params.unitCost !== null &&
    params.unitCost !== undefined
  ) {
    nextAvgCost = computeWeightedAverageCost(
      prevOnHand,
      prevAvgCost,
      params.onHandDelta,
      params.unitCost
    );
  }

  const updatedBalance = await tx.stockBalance.upsert({
    where: {
      productId_warehouseId: {
        productId: params.productId,
        warehouseId: params.warehouseId,
      },
    },
    update: {
      quantityOnHand: nextOnHand,
      quantityReserved: nextReserved,
      averageCost: nextAvgCost,
    },
    create: {
      productId: params.productId,
      warehouseId: params.warehouseId,
      quantityOnHand: nextOnHand,
      quantityReserved: nextReserved,
      minStock: params.defaultMinStock ?? 0,
      safetyBuffer: params.defaultSafetyBuffer ?? 0,
      averageCost: nextAvgCost,
    },
  });

  if (
    params.updateProductCostPrice &&
    params.movementType === "PURCHASE_IN" &&
    params.unitCost !== null &&
    params.unitCost !== undefined
  ) {
    await tx.product.update({
      where: { id: params.productId },
      data: {
        costPrice: nextAvgCost ?? params.unitCost,
      },
    });
  }

  const recordedDelta =
    params.onHandDelta !== 0 ? params.onHandDelta : (params.reservedDelta ?? 0);
  const previousRef = params.onHandDelta !== 0 ? prevOnHand : prevReserved;
  const nextRef = params.onHandDelta !== 0 ? nextOnHand : nextReserved;

  const movement = await tx.stockMovement.create({
    data: {
      productId: params.productId,
      warehouseId: params.warehouseId,
      type: params.movementType,
      quantityDelta: recordedDelta,
      previousBalance: previousRef,
      newBalance: nextRef,
      unitCost: params.unitCost ?? null,
      reference: params.reference ?? null,
      notes: params.notes ?? null,
      userId: params.userId ?? null,
      userName: params.userName ?? null,
    },
  });

  return { balance: updatedBalance, movement };
}

export async function applyStockMovementTx(
  tx: Prisma.TransactionClient,
  params: {
    product: {
      id: number;
      sku: string;
      name: string;
      isKit: boolean;
      kitItems: ReadonlyArray<{ componentProductId: number; quantity: number }>;
    };
    warehouseId: number;
    destinationWarehouseId?: number | null;
    type:
      | "PURCHASE_IN"
      | "SALE_OUT"
      | "ADJUSTMENT"
      | "RESERVE"
      | "RELEASE"
      | "TRANSFER";
    quantity: number;
    unitCost?: number | null;
    updateProductCostPrice?: boolean;
    allowNegativeStock?: boolean;
    defaultMinStock?: number;
    defaultSafetyBuffer?: number;
    reference?: string | null;
    notes?: string | null;
    userId?: string | null;
    userName?: string | null;
  }
) {
  const { product, warehouseId, destinationWarehouseId, type, quantity } =
    params;

  const commonStockOpts = {
    allowNegativeStock: params.allowNegativeStock,
    defaultMinStock: params.defaultMinStock,
    defaultSafetyBuffer: params.defaultSafetyBuffer,
  };

  if (product.isKit && type !== "SALE_OUT") {
    throw new Error(
      "O estoque de kits é calculado automaticamente pelos seus componentes. Para ajustar saldo, movimente os produtos componentes (ou registre Baixa/Venda no kit)."
    );
  }

  if (type === "SALE_OUT" && product.isKit) {
    const plan = buildKitDeductionPlan(product.kitItems, quantity);
    if (plan.length === 0) {
      throw new Error("Este kit não possui componentes cadastrados.");
    }
    const createdMovements = [];
    for (const step of plan) {
      const res = await applySingleProductMovementTx(tx, {
        ...commonStockOpts,
        productId: step.componentProductId,
        warehouseId,
        movementType: "KIT_DEDUCTION",
        onHandDelta: -step.quantity,
        reference: params.reference ?? `KIT:${product.sku}`,
        notes:
          params.notes ??
          `Baixa automática de ${step.quantity} un. referente à venda de ${quantity}x kit ${product.sku}.`,
        userId: params.userId,
        userName: params.userName,
      });
      createdMovements.push(res.movement);
    }
    return createdMovements;
  }

  if (type === "TRANSFER") {
    if (!destinationWarehouseId) {
      throw new Error("Depósito de destino obrigatório para transferência.");
    }
    const outRes = await applySingleProductMovementTx(tx, {
      ...commonStockOpts,
      productId: product.id,
      warehouseId,
      movementType: "TRANSFER_OUT",
      onHandDelta: -quantity,
      reference: params.reference,
      notes: params.notes,
      userId: params.userId,
      userName: params.userName,
    });
    const inRes = await applySingleProductMovementTx(tx, {
      ...commonStockOpts,
      productId: product.id,
      warehouseId: destinationWarehouseId,
      movementType: "TRANSFER_IN",
      onHandDelta: quantity,
      reference: params.reference,
      notes: params.notes,
      userId: params.userId,
      userName: params.userName,
    });
    return [outRes.movement, inRes.movement];
  }

  if (type === "PURCHASE_IN") {
    const res = await applySingleProductMovementTx(tx, {
      ...commonStockOpts,
      productId: product.id,
      warehouseId,
      movementType: "PURCHASE_IN",
      onHandDelta: quantity,
      unitCost: params.unitCost,
      updateProductCostPrice: params.updateProductCostPrice,
      reference: params.reference,
      notes: params.notes,
      userId: params.userId,
      userName: params.userName,
    });
    return [res.movement];
  }

  if (type === "SALE_OUT") {
    const res = await applySingleProductMovementTx(tx, {
      ...commonStockOpts,
      productId: product.id,
      warehouseId,
      movementType: "SALE_OUT",
      onHandDelta: -quantity,
      reference: params.reference,
      notes: params.notes,
      userId: params.userId,
      userName: params.userName,
    });
    return [res.movement];
  }

  if (type === "ADJUSTMENT") {
    const res = await applySingleProductMovementTx(tx, {
      ...commonStockOpts,
      productId: product.id,
      warehouseId,
      movementType: "ADJUSTMENT",
      onHandDelta: quantity,
      reference: params.reference,
      notes: params.notes,
      userId: params.userId,
      userName: params.userName,
    });
    return [res.movement];
  }

  if (type === "RESERVE") {
    const res = await applySingleProductMovementTx(tx, {
      ...commonStockOpts,
      productId: product.id,
      warehouseId,
      movementType: "RESERVE",
      onHandDelta: 0,
      reservedDelta: quantity,
      reference: params.reference,
      notes: params.notes,
      userId: params.userId,
      userName: params.userName,
    });
    return [res.movement];
  }

  // RELEASE
  const res = await applySingleProductMovementTx(tx, {
    ...commonStockOpts,
    productId: product.id,
    warehouseId,
    movementType: "RELEASE",
    onHandDelta: 0,
    reservedDelta: -quantity,
    reference: params.reference,
    notes: params.notes,
    userId: params.userId,
    userName: params.userName,
  });
  return [res.movement];
}
