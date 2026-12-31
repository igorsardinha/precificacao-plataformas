import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BadgePercent,
  BarChart3,
  Calculator,
  CheckCircle2,
  Info,
  Package,
  ShieldCheck,
  Store,
  Table2,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import {
  buildManagerReport,
  type ManagerAlertSeverity,
} from "@/lib/manager-reports";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  serializeFeeTable,
  serializePlatform,
  serializePricingTable,
  serializeProduct,
  serializeProductPlatformPrice,
  serializeShippingTable,
  serializeSpecialNegotiation,
} from "@/lib/serializers";
import { getSystemParameters } from "@/lib/system-parameters";

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatPercent(value: number): string {
  return `${value.toFixed(2).replace(".", ",")}%`;
}

function AlertIcon({ severity }: { severity: ManagerAlertSeverity }) {
  if (severity === "critical") {
    return (
      <AlertTriangle
        className="h-4 w-4 shrink-0 text-rose-600"
        aria-hidden="true"
      />
    );
  }
  if (severity === "warning") {
    return (
      <AlertCircle
        className="h-4 w-4 shrink-0 text-amber-600"
        aria-hidden="true"
      />
    );
  }
  return (
    <Info className="h-4 w-4 shrink-0 text-sky-600" aria-hidden="true" />
  );
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    return null;
  }

  if (!hasPermission(user.permissions, "dashboard:view")) {
    return (
      <AccessDenied
        title="Dashboard restrito"
        description="Seu perfil não possui acesso ao painel inicial. Utilize o menu lateral para navegar pelos módulos liberados."
      />
    );
  }

  const canProducts = hasPermission(user.permissions, "products:view");
  const canPlatforms = hasPermission(user.permissions, "platforms:view");
  const canReports = hasPermission(user.permissions, "reports:view");
  const canCalculator = hasPermission(user.permissions, "calculator:view");
  const canPricingTables = hasPermission(user.permissions, "pricing_tables:view");
  const canNegotiations = hasPermission(user.permissions, "negotiations:view");
  const canSettings = hasPermission(user.permissions, "settings:view");
  const canUsers = hasPermission(user.permissions, "users:view");
  const canRoles = hasPermission(user.permissions, "roles:view");
  const canAiOptimizer = hasPermission(user.permissions, "ai:optimizer");
  const canFinance = hasPermission(user.permissions, "finance:view");
  const canHistory = hasPermission(user.permissions, "history:view");
  const canInventory = hasPermission(user.permissions, "inventory:view");
  const canManual = hasPermission(user.permissions, "manual:view");
  const canAnalytics = canProducts && canPlatforms;

  const needUserCounts = canUsers || !canAnalytics;
  const needRoleCount = canRoles || !canAnalytics;

  const [
    fallbackProductCount,
    fallbackPlatformCount,
    fallbackActivePlatformCount,
    totalUsers,
    activeUsersCount,
    totalRoles,
    platformsSummaryList,
    productsRaw,
    platformsWithShippingRaw,
    savedPricesRaw,
    pricingTablesRaw,
    negotiationsRaw,
    systemParameters,
  ] = await Promise.all([
    canAnalytics ? Promise.resolve(0) : prisma.product.count(),
    canAnalytics ? Promise.resolve(0) : prisma.platform.count(),
    canAnalytics
      ? Promise.resolve(0)
      : prisma.platform.count({ where: { active: true } }),
    needUserCounts ? prisma.user.count() : Promise.resolve(0),
    needUserCounts
      ? prisma.user.count({ where: { active: true } })
      : Promise.resolve(0),
    needRoleCount ? prisma.role.count() : Promise.resolve(0),
    canAnalytics
      ? Promise.resolve([])
      : prisma.platform.findMany({
          orderBy: [{ active: "desc" }, { name: "asc" }],
          take: 8,
        }),
    canAnalytics
      ? prisma.product.findMany({
          orderBy: { id: "asc" },
          include: {
            specialNegotiations: {
              where: { active: true },
              orderBy: { updatedAt: "desc" },
              select: {
                purchasePrice: true,
                active: true,
                validFrom: true,
                validUntil: true,
              },
            },
            kitItems: {
              orderBy: { id: "asc" },
              include: {
                componentProduct: {
                  include: {
                    specialNegotiations: {
                      where: { active: true },
                      orderBy: { updatedAt: "desc" },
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
          },
        })
      : Promise.resolve([]),
    canAnalytics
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
                rules: {
                  orderBy: { priceMin: "asc" },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
    canAnalytics
      ? prisma.productPlatformPrice.findMany({
          orderBy: { productId: "asc" },
        })
      : Promise.resolve([]),
    canAnalytics
      ? prisma.pricingTable.findMany({
          orderBy: { updatedAt: "desc" },
          include: {
            platform: {
              select: { id: true, name: true, slug: true, color: true },
            },
            shippingTable: {
              select: { id: true, name: true },
            },
            feeTable: {
              select: { id: true, name: true },
            },
            tableType: {
              select: { id: true, name: true },
            },
            pricingType: {
              select: { id: true, name: true },
            },
            createdBy: {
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
    canAnalytics
      ? prisma.specialNegotiation.findMany({
          orderBy: [{ active: "desc" }, { updatedAt: "desc" }],
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                ean: true,
                name: true,
                costPrice: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    getSystemParameters(),
  ]);

  const totalProducts = canAnalytics
    ? productsRaw.length
    : fallbackProductCount;
  const totalPlatforms = canAnalytics
    ? platformsWithShippingRaw.length
    : fallbackPlatformCount;
  const activePlatformsCount = canAnalytics
    ? platformsWithShippingRaw.filter((p) => p.active).length
    : fallbackActivePlatformCount;

  const fallbackPlatforms = platformsSummaryList.map(serializePlatform);

  const report = canAnalytics
    ? buildManagerReport({
        products: productsRaw.map(serializeProduct),
        platforms: platformsWithShippingRaw.map((platform) => ({
          ...serializePlatform(platform),
          shippingTables: platform.shippingTables.map(serializeShippingTable),
          feeTables: platform.feeTables.map(serializeFeeTable),
        })),
        savedPrices: savedPricesRaw.map(serializeProductPlatformPrice),
        pricingTables: pricingTablesRaw.map(serializePricingTable),
        negotiations: negotiationsRaw.map(serializeSpecialNegotiation),
        lowMarginThreshold: systemParameters.lowMarginThreshold,
        expiringDaysWindow: systemParameters.negotiationExpiryWarningDays,
        defaultTaxRateOnCost: systemParameters.defaultTaxRateOnCost,
        taxBaseMode: systemParameters.taxBaseMode,
        volumetricConfig: {
          useVolumetricWeight: systemParameters.useVolumetricWeight,
          volumetricDivisor: systemParameters.volumetricDivisor,
        },
        freeShippingOverrides: {
          mandatoryThreshold: systemParameters.freeShippingMandatoryThreshold,
          minCost: systemParameters.freeShippingMinCost,
        },
      })
    : null;

  const maxPositiveMargin = report
    ? Math.max(
        1,
        ...report.platformMetrics.map((m) =>
          m.pricedCount > 0 ? Math.max(0, m.averageMarginPercent) : 0
        )
      )
    : 1;

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Olá, {user.name}
            </h1>
            <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-0.5 text-xs font-semibold text-indigo-700">
              {user.role.name}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Painel executivo de rentabilidade, cobertura do catálogo, condições
            comerciais e tabelas de precificação.
          </p>
        </div>

        {canReports || canCalculator ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {canReports && canAnalytics ? (
              <Link
                href="/relatorios"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
              >
                <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>Relatórios do Gestor</span>
              </Link>
            ) : null}
            {canCalculator && canAnalytics ? (
              <Link
                href="/calculadora"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                <Calculator className="h-4 w-4" aria-hidden="true" />
                <span>Calculadora</span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* KPIs */}
      {report ? (
        <section aria-label="Indicadores executivos">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {/* KPI 1: Catálogo & Cobertura */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Catálogo &amp; Cobertura
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Package className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2.5 text-3xl font-bold text-slate-900">
                {report.summary.totalProducts}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.summary.simpleProductsCount} simples •{" "}
                {report.summary.kitsCount} kits
              </p>
              <div className="mt-3">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                  <span>Precificados</span>
                  <span>
                    {formatPercent(report.summary.pricingCoveragePercent)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{
                      width: `${Math.min(100, report.summary.pricingCoveragePercent)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* KPI 2: Margem Líquida Média */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Margem Líq. Média
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p
                className={`mt-2.5 text-3xl font-bold ${
                  report.summary.pricedEntriesCount === 0
                    ? "text-slate-400"
                    : report.summary.averageNetMarginPercent < 0
                      ? "text-rose-600"
                      : report.summary.averageNetMarginPercent < 15
                        ? "text-amber-600"
                        : "text-emerald-600"
                }`}
              >
                {report.summary.pricedEntriesCount > 0
                  ? formatPercent(report.summary.averageNetMarginPercent)
                  : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.summary.pricedEntriesCount > 0
                  ? `Lucro líq. médio ${formatBrl(report.summary.averageNetProfit)}`
                  : "Nenhum preço salvo ainda"}
              </p>
              <p className="mt-2 text-[11px] font-medium text-slate-400">
                {report.summary.pricedEntriesCount} precificações ativas
              </p>
            </div>

            {/* KPI 3: Alertas de Margem */}
            <Link
              href="/relatorios?tab=alertas"
              className={`block rounded-2xl border p-5 shadow-xs transition hover:border-indigo-300 ${
                report.summary.negativeProfitCount > 0
                  ? "border-rose-200 bg-rose-50/40"
                  : report.summary.lowMarginCount > 0
                    ? "border-amber-200 bg-amber-50/40"
                    : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Riscos de Margem
                </span>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                    report.summary.negativeProfitCount > 0
                      ? "bg-rose-100 text-rose-600"
                      : "bg-amber-50 text-amber-600"
                  }`}
                >
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p
                className={`mt-2.5 text-3xl font-bold ${
                  report.summary.negativeProfitCount > 0
                    ? "text-rose-700"
                    : "text-slate-900"
                }`}
              >
                {report.summary.negativeProfitCount +
                  report.summary.lowMarginCount}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {report.summary.negativeProfitCount} prejuízo •{" "}
                {report.summary.lowMarginCount} margem &lt; 15%
              </p>
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600">
                Ver auditoria <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </span>
            </Link>

            {/* KPI 4: Condições Comerciais */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Condições Comerciais
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <BadgePercent className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2.5 text-3xl font-bold text-slate-900">
                {report.summary.activeNegotiationsCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Desc. médio{" "}
                <strong className="text-emerald-700">
                  {formatPercent(report.summary.averageDiscountPercent)}
                </strong>{" "}
                ({formatBrl(report.summary.totalUnitSavings)}/un)
              </p>
              {report.summary.expiringNegotiationsCount > 0 ? (
                <p className="mt-2 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                  {report.summary.expiringNegotiationsCount} vencendo em breve
                </p>
              ) : (
                <p className="mt-2 text-[11px] text-slate-400">
                  Validades sob controle
                </p>
              )}
            </div>

            {/* KPI 5: Canais & Tabelas */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Canais &amp; Tabelas
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                  <Table2 className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2.5 text-3xl font-bold text-slate-900">
                {report.summary.totalPricingTablesCount}
                <span className="ml-1.5 text-sm font-normal text-slate-400">
                  tabelas
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.summary.activePlatformsCount} /{" "}
                {report.summary.totalPlatformsCount} plataformas ativas
              </p>
              <Link
                href="/precificacao/tabelas"
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Ver tabelas criadas{" "}
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <section aria-label="Indicadores principais">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Produtos Cadastrados
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Package className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {totalProducts}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Plataformas Ativas
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Store className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {activePlatformsCount}
                <span className="ml-1.5 text-sm font-normal text-slate-400">
                  / {totalPlatforms}
                </span>
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Usuários Ativos
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {activeUsersCount}
                <span className="ml-1.5 text-sm font-normal text-slate-400">
                  / {totalUsers}
                </span>
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">
                  Perfis de Acesso
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {totalRoles}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Bloco Principal: Rentabilidade por Plataforma + Alertas Prioritários */}
      {report ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Rentabilidade por Plataforma */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Rentabilidade por Plataforma
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Margem líquida média, volume precificado e alertas de risco
                  nos preços atuais.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href="/relatorios?tab=plataformas"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <span>Relatório completo</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {report.platformMetrics.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                Nenhuma plataforma cadastrada até o momento.
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {report.platformMetrics.map((metric) => {
                  const barWidth =
                    metric.pricedCount === 0
                      ? 0
                      : metric.averageMarginPercent <= 0
                        ? Math.min(100, Math.abs(metric.averageMarginPercent) * 2)
                        : Math.min(
                            100,
                            (metric.averageMarginPercent / maxPositiveMargin) *
                              100
                          );

                  return (
                    <div
                      key={metric.platformId}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: metric.platformColor }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {metric.platformName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {metric.pricedCount} precificados • Comissão{" "}
                              {metric.commissionRate.toFixed(1)}%
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-bold ${
                            metric.pricedCount === 0
                              ? "text-slate-400"
                              : metric.averageMarginPercent < 0
                                ? "text-rose-600"
                                : metric.averageMarginPercent < 15
                                  ? "text-amber-600"
                                  : "text-emerald-600"
                          }`}
                        >
                          {metric.pricedCount > 0
                            ? formatPercent(metric.averageMarginPercent)
                            : "—"}
                        </span>
                      </div>

                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${
                            metric.averageMarginPercent < 0
                              ? "bg-rose-500"
                              : metric.averageMarginPercent < 15
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          }`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">
                          {metric.pricedCount > 0
                            ? `Lucro médio ${formatBrl(metric.averageNetProfit)}`
                            : "Sem preços salvos"}
                        </span>
                        {metric.negativeProfitCount > 0 ? (
                          <span className="font-semibold text-rose-600">
                            {metric.negativeProfitCount} prejuízo
                          </span>
                        ) : metric.lowMarginCount > 0 ? (
                          <span className="font-semibold text-amber-600">
                            {metric.lowMarginCount} margem baixa
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Alertas Prioritários do Gestor */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Alertas do Gestor
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Pontos de atenção para revisão imediata.
                </p>
              </div>
              <Link
                href="/relatorios?tab=alertas"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Ver todos
              </Link>
            </div>

            {report.alerts.length === 0 ? (
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-800">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold">Operação saudável</p>
                  <p className="mt-0.5 text-xs text-emerald-700">
                    Nenhum item no prejuízo, sem EAN ou com condição expirada.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {report.alerts.slice(0, 6).map((alert) => (
                  <Link
                    key={alert.id}
                    href={alert.href}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition hover:border-indigo-300 ${
                      alert.severity === "critical"
                        ? "border-rose-200 bg-rose-50/40"
                        : alert.severity === "warning"
                          ? "border-amber-200 bg-amber-50/40"
                          : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div className="mt-0.5">
                        <AlertIcon severity={alert.severity} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">
                          {alert.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                          {alert.description}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-800 ring-1 ring-slate-200">
                      {alert.count}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* Bloco Secundário: Tabelas Recentes + Atalhos */}
      <div className="grid gap-6 lg:grid-cols-3">
        {report ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Tabelas de Precificação Recentes
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Últimos cenários salvos com resumo de margem e acesso rápido à
                  calculadora.
                </p>
              </div>
              <Link
                href="/precificacao/tabelas"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <span>Ver todas</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {report.pricingTableMetrics.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                Nenhuma tabela criada ainda. Use a{" "}
                <Link
                  href="/calculadora"
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  Calculadora
                </Link>{" "}
                para salvar seu primeiro cenário.
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {report.pricingTableMetrics.slice(0, 5).map((table) => (
                  <div
                    key={table.tableId}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: table.platformColor }}
                        />
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {table.tableName}
                        </p>
                        {table.tableTypeName ? (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {table.tableTypeName}
                          </span>
                        ) : null}
                        {table.pricingTypeName ? (
                          <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            {table.pricingTypeName}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {table.platformName} • {table.itemCount} itens • Margem
                        alvo {formatPercent(table.targetMargin)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-4">
                      <div className="text-right">
                        <p
                          className={`text-sm font-bold ${
                            table.pricedItemCount === 0
                              ? "text-slate-400"
                              : table.averageMarginPercent < 0
                                ? "text-rose-600"
                                : table.averageMarginPercent < 15
                                  ? "text-amber-600"
                                  : "text-emerald-600"
                          }`}
                        >
                          {table.pricedItemCount > 0
                            ? formatPercent(table.averageMarginPercent)
                            : "—"}
                        </p>
                        {table.negativeProfitCount > 0 ? (
                          <p className="text-[11px] font-semibold text-rose-600">
                            {table.negativeProfitCount} prejuízo
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400">
                            % lucro médio
                          </p>
                        )}
                      </div>
                      <Link
                        href={`/calculadora?tabela=${table.tableId}`}
                        className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        Abrir
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Plataformas Configuradas
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Canais cadastrados com comissão e taxa fixa base.
                </p>
              </div>
              {canPlatforms ? (
                <Link
                  href="/plataformas"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700"
                >
                  <span>Gerenciar</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            {fallbackPlatforms.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                Nenhuma plataforma cadastrada até o momento.
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {fallbackPlatforms.map((platform) => (
                  <div
                    key={platform.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full"
                        style={{ backgroundColor: platform.color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {platform.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          Comissão {platform.commissionRate.toFixed(2)}% • Taxa
                          R$ {platform.fixedFee.toFixed(2)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`ml-2 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        platform.active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {platform.active ? "Ativa" : "Inativa"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Atalhos Rápidos & Administração */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Atalhos do Sistema
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Navegação rápida pelos módulos liberados ao seu perfil.
          </p>

          <div className="mt-4 space-y-2">
            {canReports && canAnalytics ? (
              <Link
                href="/relatorios"
                className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-2.5 text-sm font-semibold text-indigo-800 transition hover:bg-indigo-100/70"
              >
                <span>Relatórios do Gestor</span>
                <ArrowRight
                  className="h-4 w-4 text-indigo-600"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canCalculator && canAnalytics ? (
              <Link
                href="/calculadora"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Calculadora de Precificação</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canPricingTables && canAnalytics ? (
              <Link
                href="/precificacao/tabelas"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Tabelas Criadas</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canProducts ? (
              <Link
                href="/produtos"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Cadastro de Produtos</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canNegotiations ? (
              <Link
                href="/produtos/negociacoes"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Condições Comerciais</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canPlatforms ? (
              <Link
                href="/plataformas"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Plataformas e Fretes</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canUsers ? (
              <Link
                href="/usuarios"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Usuários</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                  {activeUsersCount}/{totalUsers}
                </span>
              </Link>
            ) : null}

            {canRoles ? (
              <Link
                href="/perfis"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Perfis e Permissões</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                  {totalRoles}
                </span>
              </Link>
            ) : null}

            {canAiOptimizer && systemParameters.enableAiCopilot ? (
              <Link
                href="/ia?tab=otimizador"
                className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/40 px-4 py-2.5 text-sm font-semibold text-indigo-800 transition hover:bg-indigo-100/60"
              >
                <span>Otimizador de Degraus (IA)</span>
                <ArrowRight
                  className="h-4 w-4 text-indigo-600"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canFinance ? (
              <Link
                href="/financeiro/ponto-equilibrio"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Equilíbrio &amp; Curva ABC</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canHistory ? (
              <Link
                href="/precificacao/historico"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Histórico de Preços</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canInventory && systemParameters.enableInventoryManagement ? (
              <Link
                href="/estoque"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Estoque &amp; Balanço Mobile</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canSettings ? (
              <Link
                href="/configuracoes"
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Personalização da Empresa</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {canManual ? (
              <Link
                href="/manual"
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>Manual de Uso</span>
                <ArrowRight
                  className="h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </Link>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
