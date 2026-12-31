"use client";

import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Pencil,
  Plus,
  Save,
  Target,
  Trash2,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { IconHintButton } from "@/components/ui/IconActionButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  calculateBreakEvenAndAbc,
  FIXED_COST_CATEGORIES,
  FIXED_COST_CATEGORY_LABELS,
  salesEstimateKey,
  type AbcClass,
  type FixedCostCategory,
  type MonthlyFixedCostDTO,
} from "@/lib/break-even-abc";
import type { ProductPlatformReportRow } from "@/lib/manager-reports";

interface BreakEvenAbcClientProps {
  initialFixedCosts: MonthlyFixedCostDTO[];
  initialSalesEstimates: Record<string, number>;
  productRows: ProductPlatformReportRow[];
  platforms: Array<{ id: number; name: string; color: string }>;
  canManageFixedCosts: boolean;
  canManageEstimates: boolean;
  initialTablesReady: boolean;
}

type FinanceTab = "equilibrio" | "abc";

function formatBrl(value: number | null): string {
  if (value === null) return "—";
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function abcBadgeClasses(cls: AbcClass): string {
  if (cls === "A") return "bg-emerald-100 text-emerald-800";
  if (cls === "B") return "bg-indigo-100 text-indigo-800";
  if (cls === "C") return "bg-amber-100 text-amber-800";
  return "bg-rose-100 text-rose-800";
}

function parseDecimal(raw: string): number {
  const num = Number(raw.replace(",", ".").trim());
  return Number.isFinite(num) ? num : 0;
}

export function BreakEvenAbcClient({
  initialFixedCosts,
  initialSalesEstimates,
  productRows,
  platforms,
  canManageFixedCosts,
  canManageEstimates,
  initialTablesReady,
}: BreakEvenAbcClientProps) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<FinanceTab>("equilibrio");
  const [fixedCosts, setFixedCosts] =
    useState<MonthlyFixedCostDTO[]>(initialFixedCosts);
  const [salesEstimates, setSalesEstimates] = useState<Record<string, number>>(
    initialSalesEstimates
  );
  const [draftQuantities, setDraftQuantities] = useState<Record<string, string>>(
    () => {
      const map: Record<string, string> = {};
      for (const [key, val] of Object.entries(initialSalesEstimates)) {
        map[key] = String(val);
      }
      return map;
    }
  );
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [abcFilter, setAbcFilter] = useState<"all" | AbcClass>("all");
  const [skuSearch, setSkuSearch] = useState<string>("");
  const [desiredProfitInput, setDesiredProfitInput] = useState<string>("0");

  // Formulário de Custo Fixo
  const [editingId, setEditingId] = useState<number | null>(null);
  const [costName, setCostName] = useState("");
  const [costCategory, setCostCategory] =
    useState<FixedCostCategory>("operacional");
  const [costAmountInput, setCostAmountInput] = useState("");
  const [costNotes, setCostNotes] = useState("");
  const [savingCost, setSavingCost] = useState(false);
  const [savingVolumes, setSavingVolumes] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MonthlyFixedCostDTO | null>(
    null
  );
  const [deletingCost, setDeletingCost] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const selectedPlatformId =
    platformFilter === "all" ? null : Number(platformFilter);

  const effectiveEstimates = useMemo(() => {
    const merged: Record<string, number> = { ...salesEstimates };
    for (const [key, raw] of Object.entries(draftQuantities)) {
      const trimmed = raw.trim();
      if (trimmed === "") {
        merged[key] = 0;
      } else {
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed) && parsed >= 0) {
          merged[key] = Math.floor(parsed);
        }
      }
    }
    return merged;
  }, [salesEstimates, draftQuantities]);

  const analysis = useMemo(
    () =>
      calculateBreakEvenAndAbc({
        fixedCosts,
        productRows,
        salesEstimates: effectiveEstimates,
        platformId: selectedPlatformId,
        desiredMonthlyProfit: Math.max(0, parseDecimal(desiredProfitInput)),
      }),
    [
      fixedCosts,
      productRows,
      effectiveEstimates,
      selectedPlatformId,
      desiredProfitInput,
    ]
  );

  const filteredAbcRows = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    return analysis.rows.filter((row) => {
      if (abcFilter !== "all" && row.abcClass !== abcFilter) return false;
      if (!q) return true;
      return (
        row.sku.toLowerCase().includes(q) ||
        row.productName.toLowerCase().includes(q)
      );
    });
  }, [analysis.rows, abcFilter, skuSearch]);

  function resetCostForm() {
    setEditingId(null);
    setCostName("");
    setCostCategory("operacional");
    setCostAmountInput("");
    setCostNotes("");
  }

  function startEditCost(item: MonthlyFixedCostDTO) {
    setEditingId(item.id);
    setCostName(item.name);
    setCostCategory(item.category);
    setCostAmountInput(String(item.amount));
    setCostNotes(item.notes ?? "");
    setFeedback(null);
  }

  async function handleSaveCost(e: FormEvent) {
    e.preventDefault();
    if (!canManageFixedCosts) return;
    setSavingCost(true);
    setFeedback(null);
    try {
      const payload = {
        name: costName.trim(),
        category: costCategory,
        amount: parseDecimal(costAmountInput),
        notes: costNotes.trim() || null,
        active: true,
      };
      const url = editingId
        ? `/api/finance/fixed-costs/${editingId}`
        : "/api/finance/fixed-costs";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Erro ao salvar custo fixo.",
        });
        return;
      }

      if (editingId) {
        setFixedCosts((prev) =>
          prev.map((c) => (c.id === editingId ? data.fixedCost : c))
        );
        setFeedback({ type: "success", text: "Custo fixo atualizado!" });
        toast.success("Custo fixo atualizado!");
      } else {
        setFixedCosts((prev) => [data.fixedCost, ...prev]);
        setFeedback({ type: "success", text: "Custo fixo adicionado!" });
        toast.success("Custo fixo adicionado!");
      }
      resetCostForm();
    } finally {
      setSavingCost(false);
    }
  }

  async function handleToggleCostActive(item: MonthlyFixedCostDTO) {
    if (!canManageFixedCosts) return;
    const res = await fetch(`/api/finance/fixed-costs/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !item.active }),
    });
    if (res.ok) {
      const data = await res.json();
      setFixedCosts((prev) =>
        prev.map((c) => (c.id === item.id ? data.fixedCost : c))
      );
    }
  }

  async function confirmDeleteCost() {
    if (!canManageFixedCosts || !deleteTarget) return;
    setDeletingCost(true);
    try {
      const res = await fetch(`/api/finance/fixed-costs/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setFixedCosts((prev) => prev.filter((c) => c.id !== deleteTarget.id));
        if (editingId === deleteTarget.id) resetCostForm();
        setFeedback({ type: "success", text: "Custo fixo removido." });
        toast.success(`Custo fixo "${deleteTarget.name}" removido.`);
      } else {
        toast.error("Não foi possível remover o custo fixo.");
      }
      setDeleteTarget(null);
    } finally {
      setDeletingCost(false);
    }
  }

  async function handleSaveVolumes() {
    if (!canManageEstimates || analysis.rows.length === 0) return;
    setSavingVolumes(true);
    setFeedback(null);
    try {
      const items = analysis.rows.map((row) => ({
        productId: row.productId,
        platformId: row.platformId,
        monthlyQuantity: Math.max(
          0,
          Math.floor(effectiveEstimates[row.key] ?? 0)
        ),
      }));
      const res = await fetch("/api/finance/sales-estimates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Erro ao salvar volumes.",
        });
        return;
      }
      setSalesEstimates(data.salesEstimates ?? {});
      setFeedback({
        type: "success",
        text: "Volumes mensais estimados salvos com sucesso!",
      });
      toast.success("Volumes mensais estimados salvos com sucesso!");
    } finally {
      setSavingVolumes(false);
    }
  }

  const dirtyVolumesCount = useMemo(() => {
    let count = 0;
    for (const row of analysis.rows) {
      const savedQty = salesEstimates[row.key] ?? 0;
      const draftQty = effectiveEstimates[row.key] ?? 0;
      if (savedQty !== draftQty) count += 1;
    }
    return count;
  }, [analysis.rows, salesEstimates, effectiveEstimates]);

  function handleDiscardVolumes() {
    const reset: Record<string, string> = {};
    for (const [key, val] of Object.entries(salesEstimates)) {
      reset[key] = String(val);
    }
    setDraftQuantities(reset);
    toast.info("Alterações de volume descartadas.");
  }

  const coverageClamped = Math.min(
    100,
    Math.max(0, analysis.breakEvenCoveragePercent)
  );

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Target className="h-6 w-6 text-indigo-600" aria-hidden="true" />
            <span>Ponto de Equilíbrio &amp; Curva ABC de Lucro</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cruze seus custos fixos mensais com a margem real dos SKUs para
            saber quanto precisa vender e quais itens carregam 80% do lucro.
          </p>
        </div>

        <select
          aria-label="Filtrar por plataforma"
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value)}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
        >
          <option value="all">Todas as plataformas</option>
          {platforms.map((pl) => (
            <option key={pl.id} value={String(pl.id)}>
              {pl.name}
            </option>
          ))}
        </select>
      </div>

      {!initialTablesReady ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <span>
            As tabelas <code>MonthlyFixedCost</code> /{" "}
            <code>ProductSalesEstimate</code> ainda não estão disponíveis neste
            banco. Execute <code>npx prisma migrate deploy</code> para salvar
            custos fixos e volumes estimados.
          </span>
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Abas */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("equilibrio")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
            activeTab === "equilibrio"
              ? "bg-indigo-600 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Target className="h-4 w-4" aria-hidden="true" />
          <span>Ponto de Equilíbrio &amp; Custos Fixos</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("abc")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
            activeTab === "abc"
              ? "bg-indigo-600 text-white shadow-xs"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <BarChart3 className="h-4 w-4" aria-hidden="true" />
          <span>Curva ABC de Lucro ({analysis.rows.length})</span>
        </button>
      </div>

      {/* KPIs principais */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Custos Fixos Mensais
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
            {formatBrl(analysis.totalMonthlyFixedCosts)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {fixedCosts.filter((c) => c.active).length} lançamento(s) ativo(s)
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 shadow-xs">
          <p className="text-xs font-medium text-indigo-800">
            Faturamento de Equilíbrio
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-indigo-950">
            {formatBrl(analysis.breakEvenRevenue)}
          </p>
          <p className="mt-0.5 text-[11px] text-indigo-700">
            Margem líquida ponderada:{" "}
            {analysis.weightedContributionMarginPercent.toFixed(1)}%
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Unidades para Empatar
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
            {analysis.breakEvenUnits !== null
              ? `${analysis.breakEvenUnits.toLocaleString("pt-BR")} un.`
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Lucro líquido médio: {formatBrl(analysis.averageUnitNetProfit)}/un
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-xs ${
            analysis.projectedOperatingResult >= 0
              ? "border-emerald-200 bg-emerald-50/60"
              : "border-rose-200 bg-rose-50/60"
          }`}
        >
          <p
            className={`text-xs font-medium ${
              analysis.projectedOperatingResult >= 0
                ? "text-emerald-800"
                : "text-rose-800"
            }`}
          >
            Resultado Operacional Proj.
          </p>
          <p
            className={`mt-1 text-2xl font-extrabold tabular-nums ${
              analysis.projectedOperatingResult >= 0
                ? "text-emerald-900"
                : "text-rose-900"
            }`}
          >
            {formatBrl(analysis.projectedOperatingResult)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            {analysis.mode === "estimated_volume"
              ? `Base: ${analysis.totalProjectedUnits.toLocaleString("pt-BR")} un. estimadas/mês`
              : "Simulação unitária (1 un. por anúncio)"}
          </p>
        </div>
      </div>

      {activeTab === "equilibrio" ? (
        <div className="space-y-5">
          {/* Cobertura e Meta de Lucro */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  Cobertura dos Custos Fixos
                </h2>
                <span className="font-mono text-xs font-bold text-indigo-700">
                  {analysis.breakEvenCoveragePercent.toFixed(1)}%
                </span>
              </div>
              <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    analysis.breakEvenCoveragePercent >= 100
                      ? "bg-emerald-500"
                      : analysis.breakEvenCoveragePercent >= 60
                        ? "bg-amber-500"
                        : "bg-rose-500"
                  }`}
                  style={{ width: `${coverageClamped}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
                <span>
                  Lucro líquido projetado:{" "}
                  <strong className="text-slate-900">
                    {formatBrl(analysis.totalProjectedProfit)}
                  </strong>
                </span>
                <span>
                  Fixos a cobrir:{" "}
                  <strong className="text-slate-900">
                    {formatBrl(analysis.totalMonthlyFixedCosts)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">
                Simulador de Meta de Lucro Mensal
              </h2>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label
                  htmlFor="desired-profit"
                  className="text-xs font-medium text-slate-700"
                >
                  Lucro desejado (R$/mês):
                </label>
                <input
                  id="desired-profit"
                  type="text"
                  inputMode="decimal"
                  value={desiredProfitInput}
                  onChange={(e) => setDesiredProfitInput(e.target.value)}
                  placeholder="10000"
                  className="h-10 w-36 rounded-xl border border-slate-300 bg-white px-3 text-right text-sm font-semibold tabular-nums text-slate-900"
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                <div>
                  <p className="text-[11px] text-slate-500">
                    Faturamento necessário
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-indigo-700">
                    {formatBrl(analysis.targetRevenueWithDesiredProfit)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">
                    Unidades necessárias
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-indigo-700">
                    {analysis.targetUnitsWithDesiredProfit !== null
                      ? `${analysis.targetUnitsWithDesiredProfit.toLocaleString("pt-BR")} un.`
                      : "—"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Cadastro e Lista de Custos Fixos */}
          <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
            {canManageFixedCosts ? (
              <form
                onSubmit={handleSaveCost}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <h2 className="text-sm font-bold text-slate-900">
                  {editingId ? "Editar Custo Fixo" : "Novo Custo Fixo Mensal"}
                </h2>
                <div>
                  <label
                    htmlFor="fc-name"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Descrição
                  </label>
                  <input
                    id="fc-name"
                    type="text"
                    required
                    value={costName}
                    onChange={(e) => setCostName(e.target.value)}
                    placeholder="Ex.: Aluguel Galpão, Folha, ERP"
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="fc-cat"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Categoria
                  </label>
                  <select
                    id="fc-cat"
                    value={costCategory}
                    onChange={(e) =>
                      setCostCategory(e.target.value as FixedCostCategory)
                    }
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    {FIXED_COST_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="fc-amount"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Valor mensal (R$)
                  </label>
                  <input
                    id="fc-amount"
                    type="text"
                    inputMode="decimal"
                    required
                    value={costAmountInput}
                    onChange={(e) => setCostAmountInput(e.target.value)}
                    placeholder="0,00"
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-right text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="fc-notes"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Observações (opcional)
                  </label>
                  <input
                    id="fc-notes"
                    type="text"
                    value={costNotes}
                    onChange={(e) => setCostNotes(e.target.value)}
                    placeholder="Ex.: Vencimento dia 10"
                    className="h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingCost}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {savingCost
                        ? "Salvando..."
                        : editingId
                          ? "Salvar Alteração"
                          : "Adicionar Custo"}
                    </span>
                  </button>
                  {editingId ? (
                    <button
                      type="button"
                      onClick={resetCostForm}
                      className="min-h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                  ) : null}
                </div>
              </form>
            ) : null}

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="text-sm font-bold text-slate-900">
                  Custos Fixos Cadastrados ({fixedCosts.length})
                </h2>
              </div>
              {fixedCosts.length === 0 ? (
                <div className="px-6 py-10 text-center text-xs text-slate-500">
                  Nenhum custo fixo mensal cadastrado ainda. Adicione aluguel,
                  equipe, sistemas e despesas fixas para calcular o Ponto de
                  Equilíbrio real.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        <th className="px-4 py-2.5">Descrição</th>
                        <th className="px-4 py-2.5">Categoria</th>
                        <th className="px-4 py-2.5 text-right">Valor</th>
                        <th className="px-4 py-2.5 text-center">Status</th>
                        {canManageFixedCosts ? (
                          <th className="px-4 py-2.5 text-right">Ações</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {fixedCosts.map((item) => (
                        <tr
                          key={item.id}
                          className={
                            item.active ? "hover:bg-slate-50" : "opacity-55"
                          }
                        >
                          <td className="px-4 py-2.5">
                            <p className="font-semibold text-slate-900">
                              {item.name}
                            </p>
                            {item.notes ? (
                              <p className="text-[11px] text-slate-500">
                                {item.notes}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {FIXED_COST_CATEGORY_LABELS[item.category]}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                            {formatBrl(item.amount)}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <button
                              type="button"
                              disabled={!canManageFixedCosts}
                              onClick={() => handleToggleCostActive(item)}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                item.active
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {item.active ? "Ativo" : "Inativo"}
                            </button>
                          </td>
                          {canManageFixedCosts ? (
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <IconHintButton
                                  onClick={() => startEditCost(item)}
                                  hint={`Editar ${item.name}`}
                                  icon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                                  variant="secondary"
                                  size="sm"
                                  hintAlign="right"
                                />
                                <IconHintButton
                                  onClick={() => setDeleteTarget(item)}
                                  hint={`Excluir ${item.name}`}
                                  icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                                  variant="danger"
                                  size="sm"
                                  hintAlign="right"
                                />
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Resumo Pareto A / B / C / D */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {analysis.classSummaries.map((cls) => (
              <button
                key={cls.abcClass}
                type="button"
                onClick={() =>
                  setAbcFilter(abcFilter === cls.abcClass ? "all" : cls.abcClass)
                }
                className={`rounded-2xl border p-4 text-left shadow-xs transition ${
                  abcFilter === cls.abcClass
                    ? "border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${abcBadgeClasses(cls.abcClass)}`}
                  >
                    Classe {cls.abcClass}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {cls.count} anúncio(s)
                  </span>
                </div>
                <p className="mt-2 font-mono text-lg font-extrabold tabular-nums text-slate-900">
                  {formatBrl(cls.projectedNetProfit)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {cls.abcClass === "D"
                    ? "Itens sem lucro ou em prejuízo"
                    : `${cls.profitSharePercent.toFixed(1)}% do lucro positivo`}
                </p>
              </button>
            ))}
          </div>

          {/* Barra de busca e salvar volumes */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={skuSearch}
                onChange={(e) => setSkuSearch(e.target.value)}
                placeholder="Buscar SKU ou produto..."
                className="h-9 w-64 rounded-xl border border-slate-300 px-3 text-xs"
              />
              {abcFilter !== "all" ? (
                <button
                  type="button"
                  onClick={() => setAbcFilter("all")}
                  className="h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Limpar classe ({abcFilter})
                </button>
              ) : null}
            </div>

            {canManageEstimates ? (
              <button
                type="button"
                disabled={savingVolumes || analysis.rows.length === 0}
                onClick={handleSaveVolumes}
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {savingVolumes ? "Salvando..." : "Salvar volumes estimados"}
                </span>
              </button>
            ) : null}
          </div>

          {/* Tabela Curva ABC */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            {filteredAbcRows.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                Nenhum anúncio precificado encontrado para exibir na Curva ABC.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      <th className="px-4 py-3">Classe</th>
                      <th className="px-4 py-3">SKU / Produto</th>
                      <th className="px-4 py-3">Plataforma</th>
                      <th className="px-4 py-3 text-right">Lucro Líq./un</th>
                      <th className="px-4 py-3 text-right">Qtd. Mensal Est.</th>
                      <th className="px-4 py-3 text-right">Receita Proj.</th>
                      <th className="px-4 py-3 text-right">Lucro Proj.</th>
                      <th className="px-4 py-3 text-right">% Acum.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAbcRows.map((row) => {
                      const key = salesEstimateKey(
                        row.productId,
                        row.platformId
                      );
                      const rawQty = draftQuantities[key] ?? "";
                      return (
                        <tr key={key} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${abcBadgeClasses(row.abcClass)}`}
                            >
                              {row.abcClass}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-mono font-bold text-indigo-700">
                              {row.sku}
                            </p>
                            <p className="max-w-xs truncate text-slate-600">
                              {row.productName}
                            </p>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: row.platformColor }}
                              />
                              {row.platformName}
                            </span>
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                              row.unitNetProfit < 0
                                ? "text-rose-600"
                                : "text-emerald-700"
                            }`}
                          >
                            {formatBrl(row.unitNetProfit)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {canManageEstimates ? (
                              <input
                                type="number"
                                min={0}
                                step={1}
                                aria-label={`Quantidade mensal estimada de ${row.sku}`}
                                value={rawQty}
                                onChange={(e) =>
                                  setDraftQuantities((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                placeholder={
                                  analysis.mode === "unit_simulation" ? "1" : "0"
                                }
                                className="h-8 w-20 rounded-lg border border-slate-300 bg-white px-2 text-right font-mono text-xs tabular-nums"
                              />
                            ) : (
                              <span className="font-mono tabular-nums text-slate-700">
                                {row.monthlyQuantity}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                            {formatBrl(row.projectedRevenue)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                              row.projectedNetProfit < 0
                                ? "text-rose-600"
                                : "text-slate-900"
                            }`}
                          >
                            {formatBrl(row.projectedNetProfit)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                            {row.abcClass === "D"
                              ? "—"
                              : `${row.cumulativeProfitSharePercent.toFixed(1)}%`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Barra flutuante de volumes pendentes na Curva ABC */}
      {canManageEstimates && activeTab === "abc" && dirtyVolumesCount > 0 ? (
        <div className="sticky bottom-3 z-30 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-slate-900 px-4 py-3 text-white shadow-xl print:hidden">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-slate-950">
              {dirtyVolumesCount}
            </span>
            <span>volume(s) mensal(is) alterado(s) sem salvar</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscardVolumes}
              className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-semibold text-white/90 transition hover:bg-white/10"
            >
              Descartar
            </button>
            <button
              type="button"
              disabled={savingVolumes}
              onClick={handleSaveVolumes}
              className="rounded-xl bg-indigo-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-60"
            >
              {savingVolumes ? "Salvando..." : "Salvar volumes"}
            </button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir custo fixo mensal?"
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir "${deleteTarget.name}" (${formatBrl(deleteTarget.amount)})? O Ponto de Equilíbrio será recalculado automaticamente.`
            : ""
        }
        confirmLabel="Excluir"
        loading={deletingCost}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteCost}
      />
    </div>
  );
}
