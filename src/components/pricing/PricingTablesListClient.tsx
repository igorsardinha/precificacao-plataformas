"use client";

import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { formatDateTimePtBr } from "@/lib/date-format";
import type { PricingTableStalenessDTO } from "@/lib/pricing-table-health";
import type {
  PlatformDTO,
  PricingOptionDTO,
  PricingTableDTO,
} from "@/lib/serializers";
import { formatPricingTargetLabel } from "@/lib/system-parameters-shared";

interface PricingTablesListClientProps {
  initialTables: PricingTableDTO[];
  initialStalenessByTableId: Record<number, PricingTableStalenessDTO>;
  initialStalenessFilter?: "all" | "stale" | "fresh";
  platforms: PlatformDTO[];
  tableTypes: PricingOptionDTO[];
  pricingTypes: PricingOptionDTO[];
  canEdit: boolean;
  canDelete: boolean;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatAdjustmentBadge(
  prefix: string,
  value: number,
  mode: "fixed" | "percent"
): string {
  return mode === "percent"
    ? `${prefix}: ${value}%`
    : `${prefix}: ${formatCurrency(value)}`;
}

export function PricingTablesListClient({
  initialTables,
  initialStalenessByTableId,
  initialStalenessFilter = "all",
  platforms,
  tableTypes,
  pricingTypes,
  canEdit,
  canDelete,
}: PricingTablesListClientProps) {
  const [tables, setTables] = useState<PricingTableDTO[]>(initialTables);
  const [stalenessByTableId, setStalenessByTableId] = useState<
    Record<number, PricingTableStalenessDTO>
  >(initialStalenessByTableId);
  const [searchTerm, setSearchTerm] = useState("");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [tableTypeFilter, setTableTypeFilter] = useState("all");
  const [pricingTypeFilter, setPricingTypeFilter] = useState("all");
  const [stalenessFilter, setStalenessFilter] = useState<
    "all" | "stale" | "fresh"
  >(initialStalenessFilter);

  const [recalculatingId, setRecalculatingId] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<PricingTableDTO | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const searchInputId = useId();

  const staleCount = useMemo(
    () =>
      tables.filter((t) => stalenessByTableId[t.id]?.isStale === true).length,
    [tables, stalenessByTableId]
  );

  const filteredTables = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tables.filter((t) => {
      if (platformFilter !== "all" && String(t.platformId) !== platformFilter) {
        return false;
      }
      if (
        tableTypeFilter !== "all" &&
        String(t.tableTypeId ?? "") !== tableTypeFilter
      ) {
        return false;
      }
      if (
        pricingTypeFilter !== "all" &&
        String(t.pricingTypeId ?? "") !== pricingTypeFilter
      ) {
        return false;
      }
      const isStale = stalenessByTableId[t.id]?.isStale === true;
      if (stalenessFilter === "stale" && !isStale) return false;
      if (stalenessFilter === "fresh" && isStale) return false;

      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.description ?? "").toLowerCase().includes(q) ||
        t.platform.name.toLowerCase().includes(q) ||
        (t.tableTypeName ?? "").toLowerCase().includes(q) ||
        (t.pricingTypeName ?? "").toLowerCase().includes(q) ||
        (t.createdByName ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    tables,
    searchTerm,
    platformFilter,
    tableTypeFilter,
    pricingTypeFilter,
    stalenessFilter,
    stalenessByTableId,
  ]);

  async function handleRecalculate(table: PricingTableDTO) {
    setRecalculatingId(table.id);
    setActionMessage(null);
    setActionError(null);

    try {
      const response = await fetch(
        `/api/pricing-tables/${table.id}/recalculate`,
        {
          method: "POST",
        }
      );
      const data = await response.json();
      if (!response.ok) {
        setActionError(
          data.error ?? "Não foi possível recalcular a tabela selecionada."
        );
        return;
      }

      const updatedTable: PricingTableDTO = data.table;
      const updatedStaleness: PricingTableStalenessDTO = data.staleness;

      setTables((prev) =>
        prev.map((t) => (t.id === updatedTable.id ? updatedTable : t))
      );
      setStalenessByTableId((prev) => ({
        ...prev,
        [updatedTable.id]: updatedStaleness,
      }));
      setActionMessage(
        `Tabela "${updatedTable.name}" recalculada (${data.updatedPriceCount} preço(s) ajustado(s) para margem alvo ${updatedTable.targetMargin}%).`
      );
    } catch {
      setActionError("Erro de comunicação ao recalcular a tabela.");
    } finally {
      setRecalculatingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(`/api/pricing-tables/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        setDeleteError(
          data.error ?? "Não foi possível excluir a tabela criada."
        );
        return;
      }

      setTables((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      setDeleteError("Erro de comunicação com o servidor.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tabelas Criadas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Consulte tabelas salvas, identifique custos alterados após o
            salvamento e recalcule margens em 1 clique.
          </p>
        </div>

        <Link
          href="/calculadora"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nova Tabela na Calculadora</span>
        </Link>
      </div>

      {staleCount > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                {staleCount} tabela(s) salva(s) com custo desatualizado
              </p>
              <p className="text-xs text-amber-900">
                O custo base ou condição comercial de produtos nessas tabelas
                mudou após o último salvamento. Use &ldquo;Recalcular&rdquo;
                para recompor os preços na margem alvo.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setStalenessFilter((prev) =>
                prev === "stale" ? "all" : "stale"
              )
            }
            className="shrink-0 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            {stalenessFilter === "stale"
              ? "Mostrar todas"
              : "Filtrar desatualizadas"}
          </button>
        </div>
      ) : null}

      {actionMessage ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>{actionMessage}</span>
        </p>
      ) : null}

      {actionError ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {actionError}
        </p>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-6">
          <div className="md:col-span-2">
            <label htmlFor={searchInputId} className="sr-only">
              Buscar tabelas criadas
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id={searchInputId}
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por nome, observação ou autor..."
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900"
              />
            </div>
          </div>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            aria-label="Filtrar por plataforma"
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
          >
            <option value="all">Todas as plataformas</option>
            {platforms.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={tableTypeFilter}
            onChange={(e) => setTableTypeFilter(e.target.value)}
            aria-label="Filtrar por tipo de tabela"
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
          >
            <option value="all">Todos os tipos de tabela</option>
            {tableTypes.map((opt) => (
              <option key={opt.id} value={String(opt.id)}>
                {opt.name}
              </option>
            ))}
          </select>

          <select
            value={pricingTypeFilter}
            onChange={(e) => setPricingTypeFilter(e.target.value)}
            aria-label="Filtrar por tipo de precificação"
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
          >
            <option value="all">Todos os tipos de precificação</option>
            {pricingTypes.map((opt) => (
              <option key={opt.id} value={String(opt.id)}>
                {opt.name}
              </option>
            ))}
          </select>

          <select
            value={stalenessFilter}
            onChange={(e) =>
              setStalenessFilter(e.target.value as "all" | "stale" | "fresh")
            }
            aria-label="Filtrar por status de custo"
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
          >
            <option value="all">Todos os status</option>
            <option value="stale">Desatualizadas ({staleCount})</option>
            <option value="fresh">Atualizadas</option>
          </select>
        </div>

        {filteredTables.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Table2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhuma tabela criada encontrada
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              {tables.length === 0
                ? "Acesse a Calculadora, configure seus parâmetros e clique em salvar para criar sua primeira tabela."
                : "Ajuste a busca ou os filtros para visualizar outras tabelas."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Tabela</th>
                  <th className="px-4 py-3">Plataforma / Frete</th>
                  <th className="px-4 py-3">Classificação</th>
                  <th className="px-4 py-3">Parâmetros e Ajustes</th>
                  <th className="px-4 py-3 text-right">Produtos</th>
                  <th className="px-4 py-3">Atualizada em</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTables.map((table) => {
                  const staleness = stalenessByTableId[table.id];
                  const isRecalculating = recalculatingId === table.id;
                  return (
                    <tr key={table.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-slate-900">
                            {table.name}
                          </p>
                          {staleness?.isStale ? (
                            <span
                              title={`SKUs afetados: ${staleness.affectedSkus.join(", ")}`}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                            >
                              <AlertTriangle
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              Desatualizada ({staleness.affectedItemCount} custo(s))
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                              Atualizada
                            </span>
                          )}
                        </div>
                        {table.description ? (
                          <p className="mt-0.5 max-w-xs text-xs text-slate-500">
                            {table.description}
                          </p>
                        ) : null}
                        {staleness && staleness.negativeMarginCount > 0 ? (
                          <p className="mt-1 text-[11px] font-semibold text-rose-600">
                            {staleness.negativeMarginCount} item(ns) com lucro
                            líquido negativo no custo atual
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: table.platform.color }}
                            aria-hidden="true"
                          />
                          {table.platform.name}
                        </span>
                        {table.shippingTableName ? (
                          <p className="mt-1 text-xs text-slate-500">
                            {table.shippingTableName}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          {table.tableTypeName ? (
                            <span className="inline-flex rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                              {table.tableTypeName}
                            </span>
                          ) : null}
                          {table.pricingTypeName ? (
                            <span className="inline-flex rounded-md bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">
                              {table.pricingTypeName}
                            </span>
                          ) : null}
                          {!table.tableTypeName && !table.pricingTypeName ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                            {formatPricingTargetLabel(
                              table.pricingMode,
                              table.targetMargin
                            )}
                          </span>
                          <span>
                            Comissão {table.commissionRate}% • Taxa{" "}
                            {formatCurrency(table.fixedFee)} • Imposto{" "}
                            {table.taxRateOnCost}%
                          </span>
                        </div>
                        {table.enableOtherAdditions ||
                        table.enableOtherDiscounts ? (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {table.enableOtherAdditions ? (
                              <span className="inline-flex rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                {formatAdjustmentBadge(
                                  "Acréscimos",
                                  table.defaultOtherAdditions,
                                  table.otherAdditionsType
                                )}
                              </span>
                            ) : null}
                            {table.enableOtherDiscounts ? (
                              <span className="inline-flex rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                {formatAdjustmentBadge(
                                  "Descontos",
                                  table.defaultOtherDiscounts,
                                  table.otherDiscountsType
                                )}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 text-right align-top font-semibold tabular-nums text-slate-900">
                        {table.itemCount}
                      </td>

                      <td className="px-4 py-3 align-top text-xs text-slate-500">
                        <p>{formatDateTimePtBr(table.updatedAt)}</p>
                        {table.createdByName ? (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            por {table.createdByName}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && staleness?.isStale ? (
                            <button
                              type="button"
                              onClick={() => handleRecalculate(table)}
                              disabled={recalculatingId !== null}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-600 disabled:opacity-60"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${
                                  isRecalculating ? "animate-spin" : ""
                                }`}
                                aria-hidden="true"
                              />
                              <span>
                                {isRecalculating ? "Recalculando..." : "Recalcular"}
                              </span>
                            </button>
                          ) : null}
                          <Link
                            href={`/calculadora?tabela=${table.id}`}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                          >
                            <Calculator
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Abrir</span>
                          </Link>
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(table);
                              }}
                              aria-label={`Excluir tabela ${table.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-red-600 transition hover:border-red-200 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Excluir tabela criada"
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir a tabela "${deleteTarget.name}"? Os preços padrão gravados na plataforma não serão apagados.`
            : ""
        }
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
