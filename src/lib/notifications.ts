import type { AuthUser } from "./auth";
import { hasPermission } from "./permissions";
import { calculatePricingRow } from "./pricing";
import { prisma } from "./prisma";

export type NotificationSeverity = "critical" | "warning" | "info";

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
    items.push({
      id: "expiring-negotiations",
      severity: "warning",
      title: `${input.expiringSoonNegotiationsCount} condição(ões) vencendo em 7 dias`,
      description:
        "Renove ou ajuste os custos comerciais antes do vencimento.",
      href: "/produtos/negociacoes",
      count: input.expiringSoonNegotiationsCount,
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
    info: 2,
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
    const canViewReports =
      hasPermission(user.permissions, "reports:view") &&
      canViewProducts &&
      hasPermission(user.permissions, "platforms:view");

    const todayStr = now.toISOString().slice(0, 10);
    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
    const sevenDaysEnd = new Date(
      todayStart.getTime() + 7 * 24 * 60 * 60 * 1000
    );

    const [
      expiredNegotiationsCount,
      expiringSoonNegotiationsCount,
      productsWithoutCostCount,
      savedPricesForLossCheck,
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
              validUntil: { gte: todayStart, lte: sevenDaysEnd },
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
      canViewReports
        ? prisma.productPlatformPrice.findMany({
            where: { salePrice: { gt: 0 } },
            select: {
              salePrice: true,
              customFreight: true,
              product: { select: { costPrice: true } },
              platform: { select: { commissionRate: true, fixedFee: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    let lossPricesCount = 0;
    for (const row of savedPricesForLossCheck) {
      const calc = calculatePricingRow({
        costPrice: Number(row.product.costPrice),
        salePrice: Number(row.salePrice),
        commissionRate: Number(row.platform.commissionRate),
        fixedFee: Number(row.platform.fixedFee),
        freight: Number(row.customFreight ?? 0),
        taxRateOnCost: 10,
      });
      if (calc.netProfit < 0) {
        lossPricesCount += 1;
      }
    }

    return buildHeaderNotifications({
      usesDefaultPassword: user.usesDefaultPassword,
      expiredNegotiationsCount,
      expiringSoonNegotiationsCount,
      productsWithoutCostCount,
      lossPricesCount,
    });
  } catch (error) {
    console.error("Notifications lookup fallback:", error);
    return buildHeaderNotifications({
      usesDefaultPassword: user.usesDefaultPassword,
      expiredNegotiationsCount: 0,
      expiringSoonNegotiationsCount: 0,
      productsWithoutCostCount: 0,
      lossPricesCount: 0,
    });
  }
}
