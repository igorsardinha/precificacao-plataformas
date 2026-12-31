import type { AuthUser } from "./auth";
import { hasPermission } from "./permissions";
import {
  findPriceCliffOpportunities,
  formatPriceCliffNotificationDescription,
  summarizePriceCliffOpportunities,
} from "./price-cliff-optimizer";
import { calculatePricingRow } from "./pricing";
import { evaluatePricingTableStaleness } from "./pricing-table-health";
import { prisma } from "./prisma";
import { loadSerializedProductsMap } from "./product-queries";
import {
  serializeFeeTable,
  serializePlatform,
  serializePricingTable,
  serializeProductPlatformPrice,
  serializeShippingTable,
} from "./serializers";
import { getSystemParameters } from "./system-parameters";

export type NotificationSeverity =
  | "critical"
  | "warning"
  | "opportunity"
  | "info";

export interface HeaderNotificationItem {
  id: string;
  severity: NotificationSeverity;
  title: string;
  description: string;
  href: string;
  count?: number;
}

export interface HeaderNotificationsInput {
  usesDefaultPassword: boolean;
  expiredNegotiationsCount: number;
  expiringSoonNegotiationsCount: number;
  productsWithoutCostCount: number;
  lossPricesCount: number;
  stalePricingTablesCount?: number;
  lowStockProductsCount?: number;
  expiringDaysWindow?: number;
  priceCliffOpportunitiesCount?: number;
  priceCliffLowerCount?: number;
  priceCliffRaiseCount?: number;
  priceCliffBestSummary?: string | null;
  priceCliffHref?: string;
}

export function buildHeaderNotifications(
  input: HeaderNotificationsInput
): HeaderNotificationItem[] {
  const items: HeaderNotificationItem[] = [];

  if (input.usesDefaultPassword) {
    items.push({
      id: "default-password",
      severity: "critical",
      title: "Senha padrão em uso",
      description:
        "Sua conta ainda utiliza a senha inicial. Atualize para uma senha pessoal.",
      href: "/perfil",
    });
  }

  if (input.lossPricesCount > 0) {
    items.push({
      id: "loss-prices",
      severity: "critical",
      title: `${input.lossPricesCount} preço(s) em prejuízo`,
      description:
        "Há preços salvos com lucro líquido negativo. Revise nos Relatórios do Gestor.",
      href: "/relatorios?tab=produtos&status=negative",
      count: input.lossPricesCount,
    });
  }

  if ((input.stalePricingTablesCount ?? 0) > 0) {
    items.push({
      id: "stale-pricing-tables",
      severity: "warning",
      title: `${input.stalePricingTablesCount} tabela(s) desatualizada(s)`,
      description:
        "Custos de produtos mudaram após salvar a tabela. Recalcule em 1 clique.",
      href: "/precificacao/tabelas?status=stale",
      count: input.stalePricingTablesCount,
    });
  }

  if ((input.lowStockProductsCount ?? 0) > 0) {
    items.push({
      id: "low-stock",
      severity: "warning",
      title: `${input.lowStockProductsCount} item(ns) com estoque crítico`,
      description:
        "Há SKUs zerados ou abaixo do estoque mínimo configurado.",
      href: "/estoque",
      count: input.lowStockProductsCount,
    });
  }

  if (input.expiredNegotiationsCount > 0) {
    items.push({
      id: "expired-negotiations",
      severity: "warning",
      title: `${input.expiredNegotiationsCount} condição(ões) expirada(s)`,
      description:
        "Condições comerciais ativas com validade vencida voltam ao custo base.",
      href: "/produtos/negociacoes",
      count: input.expiredNegotiationsCount,
    });
  }

  if (input.expiringSoonNegotiationsCount > 0) {
    const daysWindow = input.expiringDaysWindow ?? 7;
    items.push({
      id: "expiring-negotiations",
      severity: "warning",
      title: `${input.expiringSoonNegotiationsCount} condição(ões) vencendo em ${daysWindow} dia(s)`,
      description:
        "Renove ou ajuste os custos comerciais antes do vencimento.",
      href: "/produtos/negociacoes",
      count: input.expiringSoonNegotiationsCount,
    });
  }

  const priceCliffCount = input.priceCliffOpportunitiesCount ?? 0;
  if (priceCliffCount > 0) {
    const lowerCount = input.priceCliffLowerCount ?? 0;
    const raiseCount = input.priceCliffRaiseCount ?? 0;
    const title =
      lowerCount > 0 && raiseCount === 0
        ? `${lowerCount} produto(s) lucram mais vendendo mais barato`
        : raiseCount > 0 && lowerCount === 0
          ? `${raiseCount} oportunidade(s) de lucro subindo preço em degrau`
          : `${priceCliffCount} oportunidade(s) de lucro em degrau de preço`;

    items.push({
      id: "price-cliff-opportunities",
      severity: "opportunity",
      title,
      description:
        input.priceCliffBestSummary ??
        "Ajustes próximos a faixas de taxa ou frete aumentam o lucro líquido por unidade.",
      href: input.priceCliffHref ?? "/ia?tab=otimizador",
      count: priceCliffCount,
    });
  }

  if (input.productsWithoutCostCount > 0) {
    items.push({
      id: "products-without-cost",
      severity: "info",
      title: `${input.productsWithoutCostCount} produto(s) sem custo`,
      description:
        "Produtos simples com custo R$ 0,00 distorcem a margem calculada.",
      href: "/produtos",
      count: input.productsWithoutCostCount,
    });
  }

  const order: Record<NotificationSeverity, number> = {
    critical: 0,
    warning: 1,
    opportunity: 2,
    info: 3,
  };

  return items.sort((a, b) => order[a.severity] - order[b.severity]);
}

export async function getHeaderNotificationsForUser(
  user: AuthUser,
  now = new Date()
): Promise<HeaderNotificationItem[]> {
  try {
    const canViewNegotiations = hasPermission(
      user.permissions,
      "negotiations:view"
    );
    const canViewProducts = hasPermission(user.permissions, "products:view");
    const canViewPlatforms = hasPermission(user.permissions, "platforms:view");
    const canViewReports =
      hasPermission(user.permissions, "reports:view") &&
      canViewProducts &&
      canViewPlatforms;
    const canViewTables =
      hasPermission(user.permissions, "pricing_tables:view") &&
      canViewProducts &&
      canViewPlatforms;
    const canViewCalculator = hasPermission(user.permissions, "calculator:view");
    const canUseAi = hasPermission(user.permissions, "ai:use");
    const canComputePriceCliffs =
      canViewProducts &&
      canViewPlatforms &&
      (canUseAi || canViewCalculator || canViewReports || canViewTables);

    const sysParams = await getSystemParameters();
    const canViewInventory =
      sysParams.enableInventoryManagement &&
      hasPermission(user.permissions, "inventory:view");
    const expiringDaysWindow = Math.max(1, sysParams.negotiationExpiryWarningDays);

    const todayStr = now.toISOString().slice(0, 10);
    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
    const expiringEnd = new Date(
      todayStart.getTime() + expiringDaysWindow * 24 * 60 * 60 * 1000
    );

    const [
      expiredNegotiationsCount,
      expiringSoonNegotiationsCount,
      productsWithoutCostCount,
      savedPricesRaw,
      pricingTablesRaw,
      productsMap,
      platformsRaw,
      stockBalancesRaw,
    ] = await Promise.all([
      canViewNegotiations
        ? prisma.specialNegotiation.count({
            where: {
              active: true,
              validUntil: { lt: todayStart },
            },
          })
        : Promise.resolve(0),
      canViewNegotiations
        ? prisma.specialNegotiation.count({
            where: {
              active: true,
              validUntil: { gte: todayStart, lte: expiringEnd },
            },
          })
        : Promise.resolve(0),
      canViewProducts
        ? prisma.product.count({
            where: {
              isKit: false,
              costPrice: { lte: 0 },
            },
          })
        : Promise.resolve(0),
      canViewReports || canComputePriceCliffs
        ? prisma.productPlatformPrice.findMany({
            where: { salePrice: { gt: 0 } },
            include: {
              product: { select: { costPrice: true } },
              platform: { select: { commissionRate: true, fixedFee: true } },
              feeTable: {
                include: {
                  rules: { orderBy: { priceMin: "asc" } },
                },
              },
            },
          })
        : Promise.resolve([]),
      canViewTables
        ? prisma.pricingTable.findMany({
            include: {
              platform: {
                select: { id: true, name: true, slug: true, color: true },
              },
              feeTable: {
                select: { id: true, name: true },
              },
              items: {
                orderBy: { productId: "asc" },
              },
              _count: {
                select: { items: true },
              },
            },
          })
        : Promise.resolve([]),
      canViewTables || canComputePriceCliffs
        ? loadSerializedProductsMap()
        : Promise.resolve(new Map()),
      canComputePriceCliffs
        ? prisma.platform.findMany({
            orderBy: [{ active: "desc" }, { name: "asc" }],
            include: {
              shippingTables: {
                where: { active: true },
                orderBy: { id: "asc" },
                include: {
                  rules: {
                    orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }],
                  },
                },
              },
              feeTables: {
                where: { active: true },
                orderBy: { id: "asc" },
                include: {
                  rules: { orderBy: { priceMin: "asc" } },
                },
              },
            },
          })
        : Promise.resolve([]),
      canViewInventory
        ? prisma.stockBalance.findMany({
            select: {
              productId: true,
              quantityOnHand: true,
              quantityReserved: true,
              minStock: true,
            },
          })
        : Promise.resolve([]),
    ]);

    let lossPricesCount = 0;
    if (canViewReports) {
      for (const row of savedPricesRaw) {
        const feeTable = row.feeTable
          ? {
              meta: {
                id: row.feeTable.id,
                name: row.feeTable.name,
                sellerType: row.feeTable.sellerType,
                extraPercentRate: Number(row.feeTable.extraPercentRate),
                extraPercentMaxCap:
                  row.feeTable.extraPercentMaxCap !== null
                    ? Number(row.feeTable.extraPercentMaxCap)
                    : null,
                fixedFeeHalfPriceBelow:
                  row.feeTable.fixedFeeHalfPriceBelow !== null
                    ? Number(row.feeTable.fixedFeeHalfPriceBelow)
                    : null,
              },
              rules: row.feeTable.rules.map((rule) => ({
                id: rule.id,
                priceMin: Number(rule.priceMin),
                priceMax: rule.priceMax !== null ? Number(rule.priceMax) : null,
                commissionRate: Number(rule.commissionRate),
                fixedFee: Number(rule.fixedFee),
              })),
            }
          : null;

        const calc = calculatePricingRow({
          costPrice: Number(row.product.costPrice),
          salePrice: Number(row.salePrice),
          commissionRate: Number(row.platform.commissionRate),
          fixedFee: Number(row.platform.fixedFee),
          feeTable,
          freight: Number(row.customFreight ?? 0),
          taxRateOnCost: sysParams.defaultTaxRateOnCost,
          taxBaseMode: sysParams.taxBaseMode,
        });
        if (calc.netProfit < 0) {
          lossPricesCount += 1;
        }
      }
    }

    const volumetricConfig = {
      useVolumetricWeight: sysParams.useVolumetricWeight,
      volumetricDivisor: sysParams.volumetricDivisor,
    };
    const freeShippingOverrides = {
      mandatoryThreshold: sysParams.freeShippingMandatoryThreshold,
      minCost: sysParams.freeShippingMinCost,
    };

    const pricingTableDtos =
      canViewTables && pricingTablesRaw.length > 0
        ? pricingTablesRaw.map(serializePricingTable)
        : [];

    let stalePricingTablesCount = 0;
    if (pricingTableDtos.length > 0) {
      for (const dto of pricingTableDtos) {
        const staleness = evaluatePricingTableStaleness(
          dto,
          productsMap,
          undefined,
          volumetricConfig,
          sysParams.taxBaseMode,
          freeShippingOverrides
        );
        if (staleness.isStale) {
          stalePricingTablesCount += 1;
        }
      }
    }

    let priceCliffOpportunitiesCount = 0;
    let priceCliffLowerCount = 0;
    let priceCliffRaiseCount = 0;
    let priceCliffBestSummary: string | null = null;
    let priceCliffHref = "/ia?tab=otimizador";

    if (canComputePriceCliffs && platformsRaw.length > 0 && productsMap.size > 0) {
      const serializedPlatforms = platformsRaw.map((p) => ({
        ...serializePlatform(p),
        shippingTables: p.shippingTables.map(serializeShippingTable),
        feeTables: p.feeTables.map(serializeFeeTable),
      }));
      const serializedSavedPrices = savedPricesRaw.map(
        serializeProductPlatformPrice
      );
      const opportunities = findPriceCliffOpportunities({
        products: Array.from(productsMap.values()),
        platforms: serializedPlatforms,
        savedPrices: serializedSavedPrices,
        pricingTables: pricingTableDtos,
        defaultTaxRateOnCost: sysParams.defaultTaxRateOnCost,
        taxBaseMode: sysParams.taxBaseMode,
        volumetricConfig,
        freeShippingOverrides,
      });
      const cliffSummary = summarizePriceCliffOpportunities(opportunities);
      priceCliffOpportunitiesCount = cliffSummary.totalCount;
      priceCliffLowerCount = cliffSummary.lowerPriceCount;
      priceCliffRaiseCount = cliffSummary.raisePriceCount;
      if (cliffSummary.bestOpportunity) {
        priceCliffBestSummary = formatPriceCliffNotificationDescription(
          cliffSummary.bestOpportunity
        );
      }

      if (sysParams.enableAiCopilot && canUseAi) {
        priceCliffHref = "/ia?tab=otimizador";
      } else if (cliffSummary.bestOpportunity?.pricingTableId && canViewCalculator) {
        priceCliffHref = `/calculadora?tabela=${cliffSummary.bestOpportunity.pricingTableId}`;
      } else if (canViewCalculator) {
        priceCliffHref = "/calculadora";
      } else {
        priceCliffHref = "/relatorios";
      }
    }

    let lowStockProductsCount = 0;
    if (canViewInventory && stockBalancesRaw.length > 0) {
      const grouped = new Map<number, { avail: number; min: number }>();
      for (const b of stockBalancesRaw) {
        const cur = grouped.get(b.productId) ?? { avail: 0, min: 0 };
        cur.avail += Math.max(0, b.quantityOnHand - b.quantityReserved);
        cur.min += b.minStock;
        grouped.set(b.productId, cur);
      }
      for (const agg of grouped.values()) {
        if (agg.avail <= 0 || (agg.min > 0 && agg.avail <= agg.min)) {
          lowStockProductsCount += 1;
        }
      }
    }

    return buildHeaderNotifications({
      usesDefaultPassword: user.usesDefaultPassword,
      expiredNegotiationsCount,
      expiringSoonNegotiationsCount,
      productsWithoutCostCount,
      lossPricesCount,
      stalePricingTablesCount,
      lowStockProductsCount,
      expiringDaysWindow,
      priceCliffOpportunitiesCount,
      priceCliffLowerCount,
      priceCliffRaiseCount,
      priceCliffBestSummary,
      priceCliffHref,
    });
  } catch (error) {
    console.error("Notifications lookup fallback:", error);
    return buildHeaderNotifications({
      usesDefaultPassword: user.usesDefaultPassword,
      expiredNegotiationsCount: 0,
      expiringSoonNegotiationsCount: 0,
      productsWithoutCostCount: 0,
      lossPricesCount: 0,
      stalePricingTablesCount: 0,
    });
  }
}
