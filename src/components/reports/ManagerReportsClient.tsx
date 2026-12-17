"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BadgePercent,
  BarChart3,
  CheckCircle2,
  Download,
  Info,
  Package,
  Search,
  ShieldAlert,
  Store,
  Table2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { IconHintButton } from "@/components/ui/IconActionButton";
import {
  buildManagerReport,
  type ManagerAlertSeverity,
  type MarginHealthStatus,
  type NegotiationValidityStatus,
  type PlatformWithShippingDTO,
} from "@/lib/manager-reports";
import type {
  PricingTableDTO,
  ProductDTO,
  ProductPlatformPriceDTO,
  SpecialNegotiationDTO,
} from "@/lib/serializers";
import {
  DEFAULT_SYSTEM_PARAMETERS,
  type SystemParametersDTO,
} from "@/lib/system-parameters-shared";

type ReportTab =
  | "plataformas"
  | "produtos"
  | "tabelas"
  | "condicoes"
  | "alertas";

type ProductTypeFilter = "all" | "simple" | "kit";
type MarginStatusFilter = "all" | MarginHealthStatus;
type NegotiationStatusFilter = "all" | NegotiationValidityStatus;
type ProductSortKey =
  | "margin_asc"
  | "margin_desc"
  | "net_asc"
  | "sale_desc"
  | "sku";

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatPercent(value: number): string {
  return `${value.toFixed(2).replace(".", ",")}%`;
}

function MarginStatusBadge({ status }: { status: MarginHealthStatus }) {
  if (status === "negative") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
        Prejuízo
      </span>
    );
  }
  if (status === "low") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
        Margem Baixa
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
      Saudável
    </span>
  );
}

function NegotiationStatusBadge({
  status,
  daysRemaining,
}: {
  status: NegotiationValidityStatus;
  daysRemaining: number | null;
}) {
  switch (status) {
    case "vigente":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
          Vigente
        </span>
      );
    case "vence_em_breve":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
          Vence em {daysRemaining ?? 0}d
        </span>
      );
    case "futura":
      return (
        <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
          Futura
        </span>
      );
    case "expirada":
      return (
        <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
          Expirada
        </span>
      );
    case "inativa":
      return (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          Inativa
        </span>
      );
  }
}

function AlertSeverityIcon({ severity }: { severity: ManagerAlertSeverity }) {
  if (severity === "critical") {
    return <AlertTriangle className="h-5 w-5 text-rose-600" aria-hidden="true" />;
  }
  if (severity === "warning") {
    return <AlertCircle className="h-5 w-5 text-amber-600" aria-hidden="true" />;
  }
  return <Info className="h-5 w-5 text-sky-600" aria-hidden="true" />;
}

function PlatformVisualBadge({
  name,
  color,
  logoDataUrl,
  size = "sm",
}: {
  name: string;
  color: string;
  logoDataUrl: string | null;
  size?: "sm" | "md";
}) {
  if (logoDataUrl) {
    return (
      <span
        className={`flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white ${
          size === "md" ? "h-8 w-8 rounded-lg p-1" : "h-6 w-6 rounded-md p-0.5"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoDataUrl}
          alt={name}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={`shrink-0 rounded-full ${
        size === "md" ? "h-3.5 w-3.5" : "h-2.5 w-2.5"
      }`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    />
  );
}

export function ManagerReportsClient({
  products,
  platforms,
  savedPrices,
  pricingTables,
  negotiations,
  systemParameters = DEFAULT_SYSTEM_PARAMETERS,
  initialTab = "plataformas",
  initialStatusFilter = "all",
  initialPricingTableId = null,
  canExport = true,
  referenceNowIso,
}: {
  products: ProductDTO[];
  platforms: PlatformWithShippingDTO[];
  savedPrices: ProductPlatformPriceDTO[];
  pricingTables: PricingTableDTO[];
  negotiations: SpecialNegotiationDTO[];
  systemParameters?: SystemParametersDTO;
  initialTab?: ReportTab;
  initialStatusFilter?: MarginStatusFilter;
  initialPricingTableId?: number | null;
  canExport?: boolean;
  referenceNowIso?: string;
}) {
  const [activeTab, setActiveTab] = useState<ReportTab>(initialTab);
  const [sourceSelection, setSourceSelection] = useState<string>(
    initialPricingTableId ? `table:${initialPricingTableId}` : "current"
  );
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [productTypeFilter, setProductTypeFilter] =
    useState<ProductTypeFilter>("all");
  const [brandFilter, setBrandFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [supplierFilter, setSupplierFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] =
    useState<MarginStatusFilter>(initialStatusFilter);
  const [negotiationStatusFilter, setNegotiationStatusFilter] =
    useState<NegotiationStatusFilter>("all");
  const [sortBy, setSortBy] = useState<ProductSortKey>("margin_asc");
  const [lowMarginThresholdInput, setLowMarginThresholdInput] = useState(
    String(systemParameters.lowMarginThreshold)
  );
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const lowMarginThreshold = useMemo(() => {
    const parsed = Number(lowMarginThresholdInput.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 0) {
      return systemParameters.lowMarginThreshold;
    }
    return Math.min(100, parsed);
  }, [lowMarginThresholdInput, systemParameters.lowMarginThreshold]);

  const referenceNow = useMemo(
    () => (referenceNowIso ? new Date(referenceNowIso) : undefined),
    [referenceNowIso]
  );

  const report = useMemo(
    () =>
      buildManagerReport({
        products,
        platforms,
        savedPrices,
        pricingTables,
        negotiations,
        lowMarginThreshold,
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
        now: referenceNow,
      }),
    [
      products,
      platforms,
      savedPrices,
      pricingTables,
      negotiations,
      lowMarginThreshold,
      systemParameters.negotiationExpiryWarningDays,
      systemParameters.defaultTaxRateOnCost,
      systemParameters.taxBaseMode,
      systemParameters.useVolumetricWeight,
      systemParameters.volumetricDivisor,
      systemParameters.freeShippingMandatoryThreshold,
      systemParameters.freeShippingMinCost,
      referenceNow,
    ]
  );

  const selectedTableId = useMemo(() => {
    if (!sourceSelection.startsWith("table:")) return null;
    const id = Number(sourceSelection.slice("table:".length));
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [sourceSelection]);

  const selectedTableMetric = useMemo(
    () =>
      selectedTableId
        ? report.pricingTableMetrics.find(
            (t) => t.tableId === selectedTableId
          ) ?? null
        : null,
    [report.pricingTableMetrics, selectedTableId]
  );

  const activeBaseRows = useMemo(
    () => (selectedTableMetric ? selectedTableMetric.rows : report.productRows),
    [selectedTableMetric, report.productRows]
  );

  const facetOptions = useMemo(() => {
    const brands = new Set<string>();
    const categories = new Set<string>();
    const suppliers = new Set<string>();
    for (const p of products) {
      if (p.brand) brands.add(p.brand);
      if (p.category) categories.add(p.category);
      if (p.supplier) suppliers.add(p.supplier);
    }
    const sortPt = (a: string, b: string) => a.localeCompare(b, "pt-BR");
    return {
      brands: Array.from(brands).sort(sortPt),
      categories: Array.from(categories).sort(sortPt),
      suppliers: Array.from(suppliers).sort(sortPt),
    };
  }, [products]);

  const searchLower = search.trim().toLowerCase();

  const scopeFilteredRows = useMemo(() => {
    return activeBaseRows.filter((row) => {
      if (
        !selectedTableMetric &&
        platformFilter !== "all" &&
        row.platformId !== Number(platformFilter)
      ) {
        return false;
      }
      if (productTypeFilter === "simple" && row.isKit) return false;
      if (productTypeFilter === "kit" && !row.isKit) return false;
      if (brandFilter !== "all" && (row.brand ?? "") !== brandFilter) {
        return false;
      }
      if (categoryFilter !== "all" && (row.category ?? "") !== categoryFilter) {
        return false;
      }
      if (supplierFilter !== "all" && (row.supplier ?? "") !== supplierFilter) {
        return false;
      }
      if (searchLower) {
        const match =
          row.sku.toLowerCase().includes(searchLower) ||
          (row.ean?.toLowerCase().includes(searchLower) ?? false) ||
          row.productName.toLowerCase().includes(searchLower) ||
          (row.brand?.toLowerCase().includes(searchLower) ?? false) ||
          (row.category?.toLowerCase().includes(searchLower) ?? false) ||
          row.sourceLabel.toLowerCase().includes(searchLower);
        if (!match) return false;
      }
      return true;
    });
  }, [
    activeBaseRows,
    selectedTableMetric,
    platformFilter,
    productTypeFilter,
    brandFilter,
    categoryFilter,
    supplierFilter,
    searchLower,
  ]);

  const scopedSummary = useMemo(() => {
    const count = scopeFilteredRows.length;
    const negCount = scopeFilteredRows.filter(
      (r) => r.status === "negative"
    ).length;
    const lowCount = scopeFilteredRows.filter((r) => r.status === "low").length;
    const avgMargin =
      count > 0
        ? scopeFilteredRows.reduce((s, r) => s + r.profitMarginPercent, 0) /
          count
        : 0;
    const avgNet =
      count > 0
        ? scopeFilteredRows.reduce((s, r) => s + r.netProfit, 0) / count
        : 0;
    return {
      count,
      negCount,
      lowCount,
      avgMargin,
      avgNet,
    };
  }, [scopeFilteredRows]);

  const visibleProductRows = useMemo(() => {
    const rows =
      statusFilter === "all"
        ? [...scopeFilteredRows]
        : scopeFilteredRows.filter((r) => r.status === statusFilter);

    rows.sort((a, b) => {
      switch (sortBy) {
        case "margin_asc":
          return a.profitMarginPercent - b.profitMarginPercent;
        case "margin_desc":
          return b.profitMarginPercent - a.profitMarginPercent;
        case "net_asc":
          return a.netProfit - b.netProfit;
        case "sale_desc":
          return b.salePrice - a.salePrice;
        case "sku":
          return a.sku.localeCompare(b.sku);
      }
    });

    return rows;
  }, [scopeFilteredRows, statusFilter, sortBy]);

  const visibleNegotiations = useMemo(() => {
    return report.negotiationMetrics.filter((neg) => {
      if (
        negotiationStatusFilter !== "all" &&
        neg.status !== negotiationStatusFilter
      ) {
        return false;
      }
      if (searchLower) {
        const match =
          neg.sku.toLowerCase().includes(searchLower) ||
          (neg.ean?.toLowerCase().includes(searchLower) ?? false) ||
          neg.productName.toLowerCase().includes(searchLower) ||
          (neg.supplier?.toLowerCase().includes(searchLower) ?? false);
        if (!match) return false;
      }
      return true;
    });
  }, [report.negotiationMetrics, negotiationStatusFilter, searchLower]);

  const maxPositivePlatformMargin = useMemo(() => {
    const max = Math.max(
      1,
      ...report.platformMetrics.map((m) =>
        m.pricedCount > 0 ? Math.max(0, m.averageMarginPercent) : 0
      )
    );
    return max;
  }, [report.platformMetrics]);

  async function handleExportExcel() {
    setExporting(true);
    setExportError(null);
    try {
      const response = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lowMarginThreshold,
          platformId:
            !selectedTableMetric && platformFilter !== "all"
              ? Number(platformFilter)
              : null,
          pricingTableId: selectedTableId,
          productType: productTypeFilter,
          search,
        }),
      });

      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(
          json.error || "Não foi possível exportar o relatório para Excel."
        );
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "relatorio-gestor-precificahub.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Erro ao gerar o arquivo Excel do relatório."
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Relatórios do Gestor
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Visão executiva de margens, rentabilidade por plataforma, tabelas
            salvas, economia em compras e auditoria do catálogo.
          </p>
        </div>

        {canExport ? (
          <IconHintButton
            onClick={handleExportExcel}
            loading={exporting}
            hint="Exportar Relatório do Gestor (.xlsx)"
            icon={<Download className="h-4 w-4" aria-hidden="true" />}
            variant="emerald"
            hintPosition="bottom"
            hintAlign="right"
          />
        ) : null}
      </div>

      {exportError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {exportError}
        </div>
      ) : null}

      {/* Filtros Globais */}
      <section
        aria-label="Filtros do relatório"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div>
            <label
              htmlFor="report-source"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Fonte de Análise
            </label>
            <select
              id="report-source"
              value={sourceSelection}
              onChange={(e) => setSourceSelection(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="current">Preços Atuais por Plataforma</option>
              {report.pricingTableMetrics.map((table) => (
                <option key={table.tableId} value={`table:${table.tableId}`}>
                  Tabela: {table.tableName} ({table.platformName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="report-platform"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Plataforma
            </label>
            <select
              id="report-platform"
              value={selectedTableMetric ? String(selectedTableMetric.platformId) : platformFilter}
              disabled={Boolean(selectedTableMetric)}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
            >
              <option value="all">Todas as plataformas</option>
              {platforms.map((platform) => (
                <option key={platform.id} value={platform.id}>
                  {platform.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="report-product-type"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Tipo de Produto
            </label>
            <select
              id="report-product-type"
              value={productTypeFilter}
              onChange={(e) =>
                setProductTypeFilter(e.target.value as ProductTypeFilter)
              }
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">Todos (Simples e Kits)</option>
              <option value="simple">Apenas Produtos Simples</option>
              <option value="kit">Apenas Kits</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="report-low-margin"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Alerta Margem Baixa (%)
            </label>
            <input
              id="report-low-margin"
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={lowMarginThresholdInput}
              onChange={(e) => setLowMarginThresholdInput(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="report-search"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Buscar (SKU, EAN ou Produto)
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="report-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ex: SKU-001, 789..."
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* KPIs Executivos */}
      <section aria-label="Indicadores executivos">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Margem Líq. Média
              </span>
              {scopedSummary.avgMargin >= lowMarginThreshold ? (
                <TrendingUp
                  className="h-4 w-4 text-emerald-600"
                  aria-hidden="true"
                />
              ) : (
                <TrendingDown
                  className="h-4 w-4 text-amber-600"
                  aria-hidden="true"
                />
              )}
            </div>
            <p
              className={`mt-2 text-2xl font-bold ${
                scopedSummary.count === 0
                  ? "text-slate-400"
                  : scopedSummary.avgMargin < 0
                    ? "text-rose-600"
                    : scopedSummary.avgMargin < lowMarginThreshold
                      ? "text-amber-600"
                      : "text-emerald-600"
              }`}
            >
              {scopedSummary.count > 0
                ? formatPercent(scopedSummary.avgMargin)
                : "—"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {scopedSummary.count > 0
                ? `Lucro líq. médio: ${formatBrl(scopedSummary.avgNet)}`
                : "Nenhum item precificado no filtro"}
            </p>
          </div>

          <div
            className={`rounded-2xl border p-4 shadow-xs ${
              scopedSummary.negCount > 0
                ? "border-rose-200 bg-rose-50/50"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Itens em Prejuízo
              </span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  scopedSummary.negCount > 0
                    ? "text-rose-600"
                    : "text-slate-400"
                }`}
                aria-hidden="true"
              />
            </div>
            <p
              className={`mt-2 text-2xl font-bold ${
                scopedSummary.negCount > 0 ? "text-rose-700" : "text-slate-900"
              }`}
            >
              {scopedSummary.negCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Lucro líquido inferior a R$ 0,00
            </p>
          </div>

          <div
            className={`rounded-2xl border p-4 shadow-xs ${
              scopedSummary.lowCount > 0
                ? "border-amber-200 bg-amber-50/50"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Margem Baixa (&lt; {lowMarginThreshold}%)
              </span>
              <AlertCircle
                className={`h-4 w-4 ${
                  scopedSummary.lowCount > 0
                    ? "text-amber-600"
                    : "text-slate-400"
                }`}
                aria-hidden="true"
              />
            </div>
            <p
              className={`mt-2 text-2xl font-bold ${
                scopedSummary.lowCount > 0 ? "text-amber-700" : "text-slate-900"
              }`}
            >
              {scopedSummary.lowCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Abaixo do limite configurado
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Cobertura de Preços
              </span>
              <Package className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatPercent(report.summary.pricingCoveragePercent)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {report.summary.uniquePricedProductsCount} de{" "}
              {report.summary.totalProducts} SKUs precificados
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Economia Cond. Comerciais
              </span>
              <BadgePercent
                className="h-4 w-4 text-emerald-600"
                aria-hidden="true"
              />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              {formatBrl(report.summary.totalUnitSavings)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {report.summary.activeNegotiationsCount} vigentes • desc. médio{" "}
              {formatPercent(report.summary.averageDiscountPercent)}
            </p>
          </div>
        </div>
      </section>

      {/* Navegação por Abas */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            {
              id: "plataformas",
              label: "Por Plataforma",
              icon: Store,
              badge: report.platformMetrics.length,
            },
            {
              id: "produtos",
              label: "Rentabilidade por Produto",
              icon: BarChart3,
              badge: scopedSummary.count,
            },
            {
              id: "tabelas",
              label: "Tabelas Criadas",
              icon: Table2,
              badge: report.pricingTableMetrics.length,
            },
            {
              id: "condicoes",
              label: "Condições Comerciais",
              icon: BadgePercent,
              badge: report.negotiationMetrics.length,
            },
            {
              id: "alertas",
              label: "Auditoria & Alertas",
              icon: ShieldAlert,
              badge: report.alerts.length,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                isActive
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  isActive
                    ? "bg-indigo-500 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Aba 1: Por Plataforma */}
      {activeTab === "plataformas" ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {report.platformMetrics.map((metric) => {
              const barPercent =
                metric.pricedCount === 0
                  ? 0
                  : metric.averageMarginPercent <= 0
                    ? Math.min(100, Math.abs(metric.averageMarginPercent) * 2)
                    : Math.min(
                        100,
                        (metric.averageMarginPercent /
                          maxPositivePlatformMargin) *
                          100
                      );

              return (
                <div
                  key={metric.platformId}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <PlatformVisualBadge
                        name={metric.platformName}
                        color={metric.platformColor}
                        logoDataUrl={metric.platformLogoDataUrl}
                        size="md"
                      />
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          {metric.platformName}
                        </h2>
                        <p className="text-xs text-slate-500">
                          Comissão {formatPercent(metric.commissionRate)} • Fixa{" "}
                          {formatBrl(metric.fixedFee)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        metric.active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {metric.active ? "Ativa" : "Inativa"}
                    </span>
                  </div>

                  <div className="mt-4">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-slate-500">
                        % Lucro Líquido Médio
                      </span>
                      <span
                        className={`text-base font-bold ${
                          metric.pricedCount === 0
                            ? "text-slate-400"
                            : metric.averageMarginPercent < 0
                              ? "text-rose-600"
                              : metric.averageMarginPercent < lowMarginThreshold
                                ? "text-amber-600"
                                : "text-emerald-600"
                        }`}
                      >
                        {metric.pricedCount > 0
                          ? formatPercent(metric.averageMarginPercent)
                          : "Sem preços"}
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          metric.averageMarginPercent < 0
                            ? "bg-rose-500"
                            : metric.averageMarginPercent < lowMarginThreshold
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                        }`}
                        style={{ width: `${barPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                    <div>
                      <p className="text-[11px] text-slate-500">Precificados</p>
                      <p className="text-sm font-bold text-slate-900">
                        {metric.pricedCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Venda Média</p>
                      <p className="text-sm font-bold text-slate-900">
                        {metric.pricedCount > 0
                          ? formatBrl(metric.averageSalePrice)
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Lucro Médio</p>
                      <p
                        className={`text-sm font-bold ${
                          metric.averageNetProfit < 0
                            ? "text-rose-600"
                            : "text-slate-900"
                        }`}
                      >
                        {metric.pricedCount > 0
                          ? formatBrl(metric.averageNetProfit)
                          : "—"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {metric.negativeProfitCount > 0 ? (
                        <span className="rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                          {metric.negativeProfitCount} prejuízo
                        </span>
                      ) : null}
                      {metric.lowMarginCount > 0 ? (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                          {metric.lowMarginCount} margem baixa
                        </span>
                      ) : null}
                      {metric.negativeProfitCount === 0 &&
                      metric.lowMarginCount === 0 &&
                      metric.pricedCount > 0 ? (
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                          Margens saudáveis
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSourceSelection("current");
                        setPlatformFilter(String(metric.platformId));
                        setActiveTab("produtos");
                      }}
                      className="font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Detalhar →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Comparativo Consolidado por Plataforma
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Plataforma</th>
                    <th className="px-4 py-3 text-right">SKUs Precif.</th>
                    <th className="px-4 py-3 text-right">Sem Preço</th>
                    <th className="px-4 py-3 text-right">Venda Média</th>
                    <th className="px-4 py-3 text-right">Custo Médio</th>
                    <th className="px-4 py-3 text-right">Taxa Média</th>
                    <th className="px-4 py-3 text-right">Frete Médio</th>
                    <th className="px-4 py-3 text-right">Lucro Líq. Médio</th>
                    <th className="px-4 py-3 text-right">% Lucro Médio</th>
                    <th className="px-4 py-3 text-right">Riscos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.platformMetrics.map((metric) => (
                    <tr key={metric.platformId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div className="flex items-center gap-2">
                          <PlatformVisualBadge
                            name={metric.platformName}
                            color={metric.platformColor}
                            logoDataUrl={metric.platformLogoDataUrl}
                            size="sm"
                          />
                          <span>{metric.platformName}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">
                        {metric.pricedCount}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500">
                        {metric.unpricedCount}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-800">
                        {metric.pricedCount > 0
                          ? formatBrl(metric.averageSalePrice)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {metric.pricedCount > 0
                          ? formatBrl(metric.averageCost)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {metric.pricedCount > 0
                          ? formatBrl(metric.averageFee)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {metric.pricedCount > 0
                          ? formatBrl(metric.averageFreight)
                          : "—"}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold ${
                          metric.averageNetProfit < 0
                            ? "text-rose-600"
                            : "text-slate-900"
                        }`}
                      >
                        {metric.pricedCount > 0
                          ? formatBrl(metric.averageNetProfit)
                          : "—"}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold ${
                          metric.pricedCount === 0
                            ? "text-slate-400"
                            : metric.averageMarginPercent < 0
                              ? "text-rose-600"
                              : metric.averageMarginPercent < lowMarginThreshold
                                ? "text-amber-600"
                                : "text-emerald-600"
                        }`}
                      >
                        {metric.pricedCount > 0
                          ? formatPercent(metric.averageMarginPercent)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-xs">
                        {metric.negativeProfitCount + metric.lowMarginCount >
                        0 ? (
                          <span className="font-semibold text-rose-600">
                            {metric.negativeProfitCount} prej. /{" "}
                            {metric.lowMarginCount} baixa
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {/* Aba 2: Rentabilidade por Produto */}
      {activeTab === "produtos" ? (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: `Todos (${scopeFilteredRows.length})` },
                  {
                    id: "negative",
                    label: `Prejuízo (${scopedSummary.negCount})`,
                  },
                  {
                    id: "low",
                    label: `Margem Baixa (${scopedSummary.lowCount})`,
                  },
                  {
                    id: "healthy",
                    label: `Saudáveis (${
                      scopeFilteredRows.length -
                      scopedSummary.negCount -
                      scopedSummary.lowCount
                    })`,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    statusFilter === pill.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {facetOptions.brands.length > 0 ? (
                <select
                  aria-label="Filtrar por marca"
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
                >
                  <option value="all">Todas marcas</option>
                  {facetOptions.brands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              ) : null}

              {facetOptions.categories.length > 0 ? (
                <select
                  aria-label="Filtrar por categoria"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
                >
                  <option value="all">Todas categorias</option>
                  {facetOptions.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              ) : null}

              {facetOptions.suppliers.length > 0 ? (
                <select
                  aria-label="Filtrar por fornecedor"
                  value={supplierFilter}
                  onChange={(e) => setSupplierFilter(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
                >
                  <option value="all">Todos fornecedores</option>
                  {facetOptions.suppliers.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : null}

              <label
                htmlFor="product-sort"
                className="text-xs font-medium text-slate-500"
              >
                Ordenar:
              </label>
              <select
                id="product-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ProductSortKey)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="margin_asc">Menor % Lucro (Pior primeiro)</option>
                <option value="margin_desc">Maior % Lucro</option>
                <option value="net_asc">Menor Lucro Líq. (R$)</option>
                <option value="sale_desc">Maior Valor de Venda</option>
                <option value="sku">SKU (A-Z)</option>
              </select>
            </div>
          </div>

          {visibleProductRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhuma precificação encontrada para os filtros selecionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">SKU / EAN</th>
                    <th className="px-4 py-3">Produto</th>
                    <th className="px-4 py-3">Canal / Origem</th>
                    <th className="px-4 py-3 text-right">Custo</th>
                    <th className="px-4 py-3 text-right">Venda</th>
                    <th className="px-4 py-3 text-right">Taxa</th>
                    <th className="px-4 py-3 text-right">Frete</th>
                    <th className="px-4 py-3 text-right">Lucro Líq.</th>
                    <th className="px-4 py-3 text-right">% Lucro</th>
                    <th className="px-4 py-3">Situação</th>
                    <th className="px-4 py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleProductRows.map((row) => (
                    <tr key={row.key} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {row.sku}
                        </p>
                        {row.ean ? (
                          <p className="font-mono text-[11px] text-slate-400">
                            {row.ean}
                          </p>
                        ) : null}
                      </td>
                      <td className="max-w-xs px-4 py-3 align-top">
                        <p className="truncate font-medium text-slate-900">
                          {row.productName}
                        </p>
                        {row.brand || row.category ? (
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {[row.brand, row.category].filter(Boolean).join(" • ")}
                          </p>
                        ) : null}
                        {row.aboveCompetitor || row.belowMinMargin ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {row.aboveCompetitor && row.competitorPrice ? (
                              <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                Acima conc. ({formatBrl(row.competitorPrice)})
                              </span>
                            ) : null}
                            {row.belowMinMargin &&
                            row.minMarginPercent !== null ? (
                              <span className="inline-flex rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                                Abaixo mín. ({row.minMarginPercent.toFixed(1)}%)
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {row.isKit ? (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              KIT
                            </span>
                          ) : null}
                          {row.costSource === "negotiation" ? (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Condição Comercial
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-2">
                          <PlatformVisualBadge
                            name={row.platformName}
                            color={row.platformColor}
                            logoDataUrl={row.platformLogoDataUrl}
                            size="sm"
                          />
                          <span className="text-xs font-medium text-slate-700">
                            {row.sourceLabel}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right align-top text-slate-700">
                        {formatBrl(row.costPrice)}
                      </td>
                      <td className="px-4 py-3 text-right align-top font-semibold text-slate-900">
                        {formatBrl(row.salePrice)}
                      </td>
                      <td className="px-4 py-3 text-right align-top text-slate-600">
                        {formatBrl(row.feeValue)}
                      </td>
                      <td className="px-4 py-3 text-right align-top text-slate-600">
                        {formatBrl(row.freightValue)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right align-top font-semibold ${
                          row.netProfit < 0
                            ? "text-rose-600"
                            : "text-slate-900"
                        }`}
                      >
                        {formatBrl(row.netProfit)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right align-top font-bold ${
                          row.status === "negative"
                            ? "text-rose-600"
                            : row.status === "low"
                              ? "text-amber-600"
                              : "text-emerald-600"
                        }`}
                      >
                        {formatPercent(row.profitMarginPercent)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <MarginStatusBadge status={row.status} />
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <Link
                          href={
                            row.pricingTableId
                              ? `/calculadora?tabela=${row.pricingTableId}`
                              : "/calculadora"
                          }
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          Ajustar
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* Aba 3: Tabelas Criadas */}
      {activeTab === "tabelas" ? (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Desempenho das Tabelas Criadas
              </h2>
              <p className="text-xs text-slate-500">
                Compare margens médias, itens com risco e regras aplicadas em
                cada tabela salva.
              </p>
            </div>
            <Link
              href="/precificacao/tabelas"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Gerenciar tabelas →
            </Link>
          </div>

          {report.pricingTableMetrics.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhuma tabela de precificação salva até o momento.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tabela</th>
                    <th className="px-4 py-3">Plataforma</th>
                    <th className="px-4 py-3">Classificação</th>
                    <th className="px-4 py-3 text-right">Itens</th>
                    <th className="px-4 py-3 text-right">Alvo %</th>
                    <th className="px-4 py-3 text-right">% Lucro Médio</th>
                    <th className="px-4 py-3 text-right">Lucro Líq. Médio</th>
                    <th className="px-4 py-3 text-right">Alertas</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.pricingTableMetrics.map((table) => (
                    <tr key={table.tableId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {table.tableName}
                        </p>
                        {table.createdByName ? (
                          <p className="text-xs text-slate-400">
                            Por {table.createdByName}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <PlatformVisualBadge
                            name={table.platformName}
                            color={table.platformColor}
                            logoDataUrl={table.platformLogoDataUrl}
                            size="sm"
                          />
                          <span className="text-xs font-medium text-slate-700">
                            {table.platformName}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div className="flex flex-wrap gap-1">
                          {table.tableTypeName ? (
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                              {table.tableTypeName}
                            </span>
                          ) : null}
                          {table.pricingTypeName ? (
                            <span className="rounded bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">
                              {table.pricingTypeName}
                            </span>
                          ) : null}
                          {table.enableOtherAdditions ? (
                            <span className="rounded bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                              +Acrésc.
                            </span>
                          ) : null}
                          {table.enableOtherDiscounts ? (
                            <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                              -Desc.
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-800">
                        {table.pricedItemCount} / {table.itemCount}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {formatPercent(table.targetMargin)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold ${
                          table.pricedItemCount === 0
                            ? "text-slate-400"
                            : table.averageMarginPercent < 0
                              ? "text-rose-600"
                              : table.averageMarginPercent < lowMarginThreshold
                                ? "text-amber-600"
                                : "text-emerald-600"
                        }`}
                      >
                        {table.pricedItemCount > 0
                          ? formatPercent(table.averageMarginPercent)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {table.pricedItemCount > 0
                          ? formatBrl(table.averageNetProfit)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-xs">
                        {table.negativeProfitCount + table.lowMarginCount > 0 ? (
                          <span className="font-semibold text-rose-600">
                            {table.negativeProfitCount} prej. /{" "}
                            {table.lowMarginCount} baixa
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSourceSelection(`table:${table.tableId}`);
                              setActiveTab("produtos");
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Analisar
                          </button>
                          <Link
                            href={`/calculadora?tabela=${table.tableId}`}
                            className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            Abrir
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* Aba 4: Condições Comerciais */}
      {activeTab === "condicoes" ? (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Todas" },
                  { id: "vigente", label: "Vigentes" },
                  { id: "vence_em_breve", label: "Vencem em breve" },
                  { id: "expirada", label: "Expiradas" },
                  { id: "inativa", label: "Inativas" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setNegotiationStatusFilter(pill.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    negotiationStatusFilter === pill.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            <Link
              href="/produtos/negociacoes"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Gerenciar condições →
            </Link>
          </div>

          {visibleNegotiations.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhuma condição comercial encontrada para o filtro atual.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">SKU / EAN</th>
                    <th className="px-4 py-3">Produto</th>
                    <th className="px-4 py-3">Fornecedor</th>
                    <th className="px-4 py-3 text-right">Custo Base</th>
                    <th className="px-4 py-3 text-right">Preço Condição</th>
                    <th className="px-4 py-3 text-right">Economia Unit.</th>
                    <th className="px-4 py-3 text-right">Desconto %</th>
                    <th className="px-4 py-3">Validade</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleNegotiations.map((neg) => (
                    <tr key={neg.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {neg.sku}
                        </p>
                        {neg.ean ? (
                          <p className="font-mono text-[11px] text-slate-400">
                            {neg.ean}
                          </p>
                        ) : null}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <p className="truncate font-medium text-slate-900">
                          {neg.productName}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {neg.supplier ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {formatBrl(neg.baseCostPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatBrl(neg.purchasePrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                        {formatBrl(neg.unitSavings)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">
                        {formatPercent(neg.discountPercent)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {neg.validFrom || neg.validUntil
                          ? `${neg.validFrom ?? "…"} até ${neg.validUntil ?? "…"}`
                          : "Sem expiração"}
                      </td>
                      <td className="px-4 py-3">
                        <NegotiationStatusBadge
                          status={neg.status}
                          daysRemaining={neg.daysRemaining}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* Aba 5: Auditoria & Alertas */}
      {activeTab === "alertas" ? (
        <div className="space-y-6">
          {report.alerts.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-emerald-800">
              <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold">
                  Nenhum alerta crítico encontrado
                </h2>
                <p className="text-sm text-emerald-700">
                  Todos os produtos estão com custo, EAN, validade de condições
                  e margens dentro dos parâmetros esperados.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {report.alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs ${
                    alert.severity === "critical"
                      ? "border-rose-200 bg-rose-50/40"
                      : alert.severity === "warning"
                        ? "border-amber-200 bg-amber-50/40"
                        : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">
                      <AlertSeverityIcon severity={alert.severity} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-slate-900">
                          {alert.title}
                        </h2>
                        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-800 ring-1 ring-slate-200">
                          {alert.count}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {alert.description}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end">
                    <Link
                      href={alert.href}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      <span>{alert.actionLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Produtos sem preço */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Produtos sem Preço Salvo ({report.unpricedProducts.length})
                </h3>
                <Link
                  href="/calculadora"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Abrir calculadora →
                </Link>
              </div>
              {report.unpricedProducts.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  Todos os produtos possuem ao menos uma precificação salva.
                </p>
              ) : (
                <ul className="mt-4 max-h-64 divide-y divide-slate-100 overflow-y-auto text-xs">
                  {report.unpricedProducts.slice(0, 20).map((product) => (
                    <li
                      key={product.id}
                      className="flex items-center justify-between py-2"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="truncate font-medium text-slate-800">
                          {product.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {product.sku}
                          {product.ean ? ` • EAN ${product.ean}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold text-slate-700">
                        Custo {formatBrl(product.effectiveCostPrice)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Produtos com custo zerado ou sem EAN */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Auditoria de Cadastro (Custo Zero / Sem EAN)
                </h3>
                <Link
                  href="/produtos"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Ir para produtos →
                </Link>
              </div>
              {report.zeroCostProducts.length === 0 &&
              report.productsWithoutEan.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  Nenhum produto com custo zerado ou sem código EAN.
                </p>
              ) : (
                <ul className="mt-4 max-h-64 divide-y divide-slate-100 overflow-y-auto text-xs">
                  {report.zeroCostProducts.slice(0, 10).map((product) => (
                    <li
                      key={`zero-${product.id}`}
                      className="flex items-center justify-between py-2"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="truncate font-medium text-slate-800">
                          {product.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {product.sku}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                        Custo R$ 0,00
                      </span>
                    </li>
                  ))}
                  {report.productsWithoutEan.slice(0, 10).map((product) => (
                    <li
                      key={`ean-${product.id}`}
                      className="flex items-center justify-between py-2"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="truncate font-medium text-slate-800">
                          {product.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {product.sku}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        Sem EAN
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
