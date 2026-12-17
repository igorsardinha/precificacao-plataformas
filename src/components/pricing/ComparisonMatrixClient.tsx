"use client";

import {
  AlertTriangle,
  Award,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Search,
  TrendingDown,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  IconHintButton,
  IconHintLink,
} from "@/components/ui/IconActionButton";
import { buildSkuPlatformMatrix } from "@/lib/comparison-matrix";
import type { PlatformWithShippingDTO } from "@/lib/manager-reports";
import type { ProductDTO, ProductPlatformPriceDTO } from "@/lib/serializers";
import {
  DEFAULT_SYSTEM_PARAMETERS,
  type SystemParametersDTO,
} from "@/lib/system-parameters-shared";

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function ComparisonMatrixClient({
  products,
  platforms,
  savedPrices,
  systemParameters = DEFAULT_SYSTEM_PARAMETERS,
  canExport,
}: {
  products: ProductDTO[];
  platforms: PlatformWithShippingDTO[];
  savedPrices: ProductPlatformPriceDTO[];
  systemParameters?: SystemParametersDTO;
  canExport: boolean;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "simple" | "kit">("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [alertFilter, setAlertFilter] = useState<
    "all" | "loss" | "above_competitor" | "below_min_margin" | "unpriced"
  >("all");
  const [lowMarginInput, setLowMarginInput] = useState(
    String(systemParameters.lowMarginThreshold)
  );
  const [includeInactive, setIncludeInactive] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(systemParameters.defaultPageSize);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const lowMarginThreshold = useMemo(() => {
    const parsed = Number(lowMarginInput.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 0) {
      return systemParameters.lowMarginThreshold;
    }
    return Math.min(100, parsed);
  }, [lowMarginInput, systemParameters.lowMarginThreshold]);

  const facets = useMemo(() => {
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

  const matrix = useMemo(
    () =>
      buildSkuPlatformMatrix({
        products,
        platforms,
        savedPrices,
        lowMarginThreshold,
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
        includeInactivePlatforms: includeInactive,
      }),
    [
      products,
      platforms,
      savedPrices,
      lowMarginThreshold,
      includeInactive,
      systemParameters.defaultTaxRateOnCost,
      systemParameters.taxBaseMode,
      systemParameters.useVolumetricWeight,
      systemParameters.volumetricDivisor,
      systemParameters.freeShippingMandatoryThreshold,
      systemParameters.freeShippingMinCost,
    ]
  );

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return matrix.rows.filter((row) => {
      const p = row.product;
      if (typeFilter === "simple" && p.isKit) return false;
      if (typeFilter === "kit" && !p.isKit) return false;
      if (brandFilter !== "all" && (p.brand ?? "") !== brandFilter) return false;
      if (categoryFilter !== "all" && (p.category ?? "") !== categoryFilter) {
        return false;
      }
      if (supplierFilter !== "all" && (p.supplier ?? "") !== supplierFilter) {
        return false;
      }
      if (alertFilter === "loss" && !row.hasLoss) return false;
      if (alertFilter === "above_competitor" && !row.hasAboveCompetitor) {
        return false;
      }
      if (alertFilter === "below_min_margin" && !row.hasBelowMinMargin) {
        return false;
      }
      if (
        alertFilter === "unpriced" &&
        row.pricedPlatformsCount >= matrix.platforms.length
      ) {
        return false;
      }

      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        (p.ean ?? "").toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.brand ?? "").toLowerCase().includes(q) ||
        (p.category ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    matrix,
    searchTerm,
    typeFilter,
    brandFilter,
    categoryFilter,
    supplierFilter,
    alertFilter,
  ]);

  const totalPages = Math.max(
    1,
    pageSize <= 0 ? 1 : Math.ceil(filteredRows.length / pageSize)
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    if (pageSize <= 0) return filteredRows;
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  async function handleExportExcel() {
    setExporting(true);
    setExportError(null);
    try {
      const response = await fetch("/api/matrix/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platforms: matrix.platforms.map((p) => ({ id: p.id, name: p.name })),
          rows: filteredRows.map((r) => ({
            sku: r.product.sku,
            ean: r.product.ean,
            name: r.product.name,
            brand: r.product.brand,
            category: r.product.category,
            effectiveCostPrice: r.product.effectiveCostPrice,
            competitorPrice: r.product.competitorPrice,
            minMarginPercent: r.product.minMarginPercent,
            cells: Object.fromEntries(
              Object.entries(r.cellsByPlatformId).map(([pid, c]) => [
                pid,
                {
                  priced: c.priced,
                  salePrice: c.salePrice,
                  netProfit: c.netProfit,
                  profitMarginPercent: c.profitMarginPercent,
                },
              ])
            ),
          })),
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        setExportError(err.error ?? "Não foi possível exportar a matriz.");
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "matriz-comparativa-plataformas.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Erro de conexão ao exportar a matriz.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Matriz Comparativa SKU × Plataformas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare lado a lado Preço de Venda, Lucro Líquido e % Margem entre
            todos os canais para ajustar sua estratégia.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport ? (
            <IconHintButton
              onClick={handleExportExcel}
              disabled={filteredRows.length === 0}
              loading={exporting}
              hint="Exportar Matriz Comparativa (.xlsx)"
              icon={<Download className="h-4 w-4" aria-hidden="true" />}
              variant="emerald"
              hintPosition="bottom"
            />
          ) : null}

          <IconHintLink
            href="/calculadora"
            hint="Abrir Calculadora de Precificação"
            icon={<Columns3 className="h-4 w-4" aria-hidden="true" />}
            variant="primary"
            hintPosition="bottom"
            hintAlign="right"
          />
        </div>
      </div>

      {exportError ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {exportError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            SKUs / Canais na matriz
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {matrix.summary.totalProducts} × {matrix.summary.totalPlatforms}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {matrix.summary.fullyPricedProductsCount} com preço em todos os
            canais
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Preços em prejuízo</span>
            <TrendingDown className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-rose-700">
            {matrix.summary.lossCellsCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Células com lucro líquido &lt; R$ 0,00
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Acima do concorrente</span>
            <AlertTriangle
              className="h-4 w-4 text-amber-600"
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-amber-700">
            {matrix.summary.aboveCompetitorCellsCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Células acima do preço de mercado
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Abaixo da margem mínima</span>
            <Award className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-indigo-700">
            {matrix.summary.belowMinMarginCellsCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Células abaixo da meta mínima do SKU
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4">
          <div className="grid gap-3 md:grid-cols-6">
            <div className="relative md:col-span-2">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Buscar SKU, EAN, produto ou marca..."
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-10 text-sm text-slate-900"
              />
            </div>

            <select
              aria-label="Filtrar por tipo de produto"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as "all" | "simple" | "kit");
                setCurrentPage(1);
              }}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
            >
              <option value="all">Simples e Kits</option>
              <option value="simple">Somente Simples</option>
              <option value="kit">Somente Kits</option>
            </select>

            <select
              aria-label="Filtrar por marca"
              value={brandFilter}
              onChange={(e) => {
                setBrandFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
            >
              <option value="all">Todas as marcas</option>
              {facets.brands.map((b) => (
                <option key={b} value={b}>
                  Marca: {b}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por categoria"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
            >
              <option value="all">Todas as categorias</option>
              {facets.categories.map((c) => (
                <option key={c} value={c}>
                  Cat.: {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por alerta"
              value={alertFilter}
              onChange={(e) => {
                setAlertFilter(
                  e.target.value as
                    | "all"
                    | "loss"
                    | "above_competitor"
                    | "below_min_margin"
                    | "unpriced"
                );
                setCurrentPage(1);
              }}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
            >
              <option value="all">Todos os alertas</option>
              <option value="loss">Com prejuízo</option>
              <option value="above_competitor">Acima do concorrente</option>
              <option value="below_min_margin">Abaixo da margem mín.</option>
              <option value="unpriced">Faltando precificar</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              {facets.suppliers.length > 0 ? (
                <select
                  aria-label="Filtrar por fornecedor"
                  value={supplierFilter}
                  onChange={(e) => {
                    setSupplierFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  <option value="all">Todos os fornecedores</option>
                  {facets.suppliers.map((s) => (
                    <option key={s} value={s}>
                      Fornecedor: {s}
                    </option>
                  ))}
                </select>
              ) : null}

              <label className="inline-flex items-center gap-2">
                <span>Margem baixa abaixo de (%):</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={lowMarginInput}
                  onChange={(e) => setLowMarginInput(e.target.value)}
                  className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-right text-xs font-medium text-slate-900"
                />
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(e) => setIncludeInactive(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                <span>Incluir plataformas inativas</span>
              </label>
            </div>

            <span>
              Exibindo {filteredRows.length} SKU(s) • Melhor margem destacada em{" "}
              <strong className="text-emerald-700">verde</strong>
            </span>
          </div>
        </div>

        {paginatedRows.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            Nenhum SKU encontrado para os filtros selecionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wide text-slate-600">
                  <th className="sticky left-0 z-10 min-w-[240px] border-r border-slate-200 bg-slate-50 px-4 py-3">
                    SKU / Produto / Referência
                  </th>
                  <th className="min-w-[110px] border-r border-slate-200 px-3 py-3 text-right">
                    Custo Efetivo
                  </th>
                  {matrix.platforms.map((platform) => (
                    <th
                      key={platform.id}
                      className="min-w-[180px] border-r border-slate-200 px-3 py-3"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: platform.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-bold text-slate-800">
                          {platform.name}
                        </span>
                      </div>
                      <span className="mt-0.5 block font-normal text-[10px] lowercase text-slate-500">
                        venda • lucro líq. • % margem
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedRows.map((row) => {
                  const p = row.product;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-3 align-top">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-indigo-700">
                            {p.sku}
                          </span>
                          {p.isKit ? (
                            <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                              Kit
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 font-medium text-slate-900">
                          {p.name}
                        </p>
                        {p.brand || p.category ? (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {[p.brand, p.category].filter(Boolean).join(" • ")}
                          </p>
                        ) : null}
                        {p.competitorPrice !== null ||
                        p.minMarginPercent !== null ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {p.competitorPrice !== null ? (
                              <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">
                                Mercado: {formatBrl(p.competitorPrice)}
                              </span>
                            ) : null}
                            {p.minMarginPercent !== null ? (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                                Mín.: {p.minMarginPercent.toFixed(1)}%
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </td>

                      <td className="border-r border-slate-200 px-3 py-3 text-right align-top tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {formatBrl(p.effectiveCostPrice)}
                        </span>
                        {p.costSource !== "base" ? (
                          <span className="mt-0.5 block text-[10px] text-emerald-700">
                            Condição ativa
                          </span>
                        ) : null}
                      </td>

                      {matrix.platforms.map((platform) => {
                        const cell = row.cellsByPlatformId[platform.id];
                        const isBest =
                          row.bestPlatformId === platform.id &&
                          row.pricedPlatformsCount > 1;

                        if (!cell || !cell.priced) {
                          return (
                            <td
                              key={platform.id}
                              className="border-r border-slate-200 px-3 py-3 text-center align-middle text-slate-400"
                            >
                              <Link
                                href={`/calculadora?plataforma=${platform.id}`}
                                className="inline-block rounded-lg border border-dashed border-slate-300 px-2.5 py-1 text-[11px] hover:border-indigo-400 hover:text-indigo-600"
                              >
                                Sem preço
                              </Link>
                            </td>
                          );
                        }

                        const cellBg =
                          cell.netProfit < 0
                            ? "bg-rose-50/60"
                            : isBest
                              ? "bg-emerald-50/70"
                              : cell.aboveCompetitor || cell.belowMinMargin
                                ? "bg-amber-50/50"
                                : "";

                        return (
                          <td
                            key={platform.id}
                            className={`border-r border-slate-200 px-3 py-3 align-top tabular-nums ${cellBg}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-slate-900">
                                {formatBrl(cell.salePrice)}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                  cell.status === "negative"
                                    ? "bg-rose-100 text-rose-700"
                                    : cell.status === "low"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-emerald-100 text-emerald-700"
                                }`}
                              >
                                {cell.profitMarginPercent.toFixed(1)}%
                              </span>
                            </div>

                            <div className="mt-1 flex items-center justify-between text-[11px]">
                              <span className="text-slate-500">Lucro líq.:</span>
                              <span
                                className={`font-semibold ${
                                  cell.netProfit < 0
                                    ? "text-rose-700"
                                    : "text-slate-700"
                                }`}
                              >
                                {formatBrl(cell.netProfit)}
                              </span>
                            </div>

                            <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-500">
                              <span>Markup:</span>
                              <span className="font-medium text-slate-600">
                                {cell.markupPercent.toFixed(1)}% ({cell.markupFactor.toFixed(2)}x)
                              </span>
                            </div>

                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {isBest ? (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  <Award className="h-3 w-3" aria-hidden="true" />
                                  Melhor canal
                                </span>
                              ) : null}
                              {cell.aboveCompetitor ? (
                                <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                  +{cell.competitorDiffPercent?.toFixed(1)}% vs
                                  mercado
                                </span>
                              ) : null}
                              {cell.belowMinMargin ? (
                                <span className="inline-flex rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                                  Abaixo mín.
                                </span>
                              ) : null}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {filteredRows.length > 0 ? (
          <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span>SKUs por página:</span>
              <select
                aria-label="SKUs por página"
                value={String(pageSize)}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
              >
                <option value="15">15</option>
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
                <option value="0">Todos ({filteredRows.length})</option>
              </select>
            </div>

            {pageSize > 0 ? (
              <div className="flex items-center gap-2">
                <span>
                  Página {safePage} de {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Próxima
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
