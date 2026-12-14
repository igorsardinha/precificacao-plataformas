"use client";

import {
  ArrowLeft,
  Calculator,
  Info,
  Pencil,
  Percent,
  Plus,
  Sparkles,
  Trash2,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  IconHintButton,
  IconHintLink,
} from "@/components/ui/IconActionButton";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import {
  FEE_TABLE_PRESETS,
  type FeePresetId,
} from "@/lib/fee-presets";
import {
  FEE_SELLER_TYPE_LABELS,
  formatFeePriceRangeLabel,
  resolveFeeForPrice,
  type FeeSellerType,
} from "@/lib/fees";
import type {
  FeeRuleDTO,
  FeeTableDTO,
  PlatformDTO,
} from "@/lib/serializers";
import { slugify } from "@/lib/validators";

interface FeeTablesClientProps {
  platform: PlatformDTO;
  initialTables: FeeTableDTO[];
  canEdit: boolean;
}

interface TableFormState {
  name: string;
  slug: string;
  description: string;
  sellerType: FeeSellerType;
  extraPercentRate: string;
  extraPercentMaxCap: string;
  fixedFeeHalfPriceBelow: string;
  active: boolean;
}

interface RuleFormState {
  priceMin: string;
  priceMax: string;
  commissionRate: string;
  fixedFee: string;
}

const EMPTY_TABLE_FORM: TableFormState = {
  name: "",
  slug: "",
  description: "",
  sellerType: "geral",
  extraPercentRate: "0",
  extraPercentMaxCap: "",
  fixedFeeHalfPriceBelow: "",
  active: true,
};

const EMPTY_RULE_FORM: RuleFormState = {
  priceMin: "0",
  priceMax: "",
  commissionRate: "14",
  fixedFee: "0",
};

function parseDecimal(raw: string): number {
  return Number(raw.replace(",", ".").trim());
}

function parseNullableDecimal(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return parseDecimal(trimmed);
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function FeeTablesClient({
  platform,
  initialTables,
  canEdit,
}: FeeTablesClientProps) {
  const [tables, setTables] = useState<FeeTableDTO[]>(initialTables);
  const [selectedTableId, setSelectedTableId] = useState<number>(
    initialTables[0]?.id ?? 0
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [presetLoadingId, setPresetLoadingId] = useState<FeePresetId | null>(
    null
  );

  // Modal Criar/Editar Tabela
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<FeeTableDTO | null>(null);
  const [tableForm, setTableForm] = useState<TableFormState>(EMPTY_TABLE_FORM);
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [tableSaving, setTableSaving] = useState(false);
  const [tableFormError, setTableFormError] = useState<string | null>(null);

  // Excluir Tabela
  const [deleteTableTarget, setDeleteTableTarget] =
    useState<FeeTableDTO | null>(null);
  const [deletingTable, setDeletingTable] = useState(false);

  // Modal Criar/Editar Faixa (Rule)
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<FeeRuleDTO | null>(null);
  const [ruleForm, setRuleForm] = useState<RuleFormState>(EMPTY_RULE_FORM);
  const [ruleSaving, setRuleSaving] = useState(false);
  const [ruleFormError, setRuleFormError] = useState<string | null>(null);

  // Excluir Faixa
  const [deleteRuleTarget, setDeleteRuleTarget] = useState<FeeRuleDTO | null>(
    null
  );
  const [deletingRule, setDeletingRule] = useState(false);

  // Simulador em tempo real
  const [simPriceInput, setSimPriceInput] = useState("89.90");
  const tableModalTitleId = useId();
  const ruleModalTitleId = useId();

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? tables[0] ?? null,
    [tables, selectedTableId]
  );

  const sortedRules = useMemo(
    () =>
      selectedTable
        ? [...selectedTable.rules].sort((a, b) => a.priceMin - b.priceMin)
        : [],
    [selectedTable]
  );

  const simulation = useMemo(() => {
    if (!selectedTable) return null;
    const price = parseDecimal(simPriceInput);
    const safePrice = Number.isFinite(price) && price > 0 ? price : 0;
    const lookup = resolveFeeForPrice(
      { meta: selectedTable, rules: selectedTable.rules },
      safePrice,
      {
        commissionRate: platform.commissionRate,
        fixedFee: platform.fixedFee,
      }
    );
    const effectiveRate =
      safePrice > 0 ? (lookup.totalFeeValue / safePrice) * 100 : 0;
    return {
      price: safePrice,
      lookup,
      effectiveRate,
    };
  }, [platform.commissionRate, platform.fixedFee, selectedTable, simPriceInput]);

  async function handleLoadPreset(presetId: FeePresetId) {
    setFeedback(null);
    setErrorBanner(null);
    setPresetLoadingId(presetId);

    try {
      const response = await fetch(
        `/api/platforms/${platform.id}/fee-tables/preset`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ presetId }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        setErrorBanner(
          data.error ?? "Não foi possível carregar o modelo de taxas."
        );
        return;
      }

      const created = data.table as FeeTableDTO;
      setTables((prev) => [...prev, created]);
      setSelectedTableId(created.id);
      setFeedback(`Modelo "${created.name}" adicionado com sucesso.`);
    } catch {
      setErrorBanner("Erro de conexão ao carregar o modelo de taxas.");
    } finally {
      setPresetLoadingId(null);
    }
  }

  function openCreateTableModal() {
    setEditingTable(null);
    setTableForm({
      ...EMPTY_TABLE_FORM,
      name: `${platform.name} — Taxa por Faixa`,
      slug: slugify(`${platform.name}-taxa-por-faixa`),
    });
    setSlugEditedManually(false);
    setTableFormError(null);
    setTableModalOpen(true);
  }

  function openEditTableModal(table: FeeTableDTO) {
    setEditingTable(table);
    setTableForm({
      name: table.name,
      slug: table.slug,
      description: table.description ?? "",
      sellerType: table.sellerType,
      extraPercentRate: String(table.extraPercentRate),
      extraPercentMaxCap:
        table.extraPercentMaxCap !== null
          ? String(table.extraPercentMaxCap)
          : "",
      fixedFeeHalfPriceBelow:
        table.fixedFeeHalfPriceBelow !== null
          ? String(table.fixedFeeHalfPriceBelow)
          : "",
      active: table.active,
    });
    setSlugEditedManually(true);
    setTableFormError(null);
    setTableModalOpen(true);
  }

  async function handleSaveTable(e: FormEvent) {
    e.preventDefault();
    setTableFormError(null);
    setFeedback(null);
    setErrorBanner(null);
    setTableSaving(true);

    try {
      const payload = {
        name: tableForm.name,
        slug: tableForm.slug,
        description: tableForm.description || null,
        sellerType: tableForm.sellerType,
        extraPercentRate: parseDecimal(tableForm.extraPercentRate) || 0,
        extraPercentMaxCap: parseNullableDecimal(tableForm.extraPercentMaxCap),
        fixedFeeHalfPriceBelow: parseNullableDecimal(
          tableForm.fixedFeeHalfPriceBelow
        ),
        active: tableForm.active,
      };

      const url = editingTable
        ? `/api/platforms/${platform.id}/fee-tables/${editingTable.id}`
        : `/api/platforms/${platform.id}/fee-tables`;

      const response = await fetch(url, {
        method: editingTable ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        setTableFormError(
          data.error ?? "Não foi possível salvar a tabela de taxas."
        );
        return;
      }

      const saved = data.table as FeeTableDTO;
      if (editingTable) {
        setTables((prev) =>
          prev.map((item) => (item.id === saved.id ? saved : item))
        );
        setFeedback(`Tabela "${saved.name}" atualizada.`);
      } else {
        setTables((prev) => [...prev, saved]);
        setSelectedTableId(saved.id);
        setFeedback(`Tabela "${saved.name}" criada.`);
      }
      setTableModalOpen(false);
    } catch {
      setTableFormError("Erro de conexão ao salvar tabela de taxas.");
    } finally {
      setTableSaving(false);
    }
  }

  async function handleDeleteTable() {
    if (!deleteTableTarget) return;
    setDeletingTable(true);
    setErrorBanner(null);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/platforms/${platform.id}/fee-tables/${deleteTableTarget.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        setErrorBanner(
          data.error ?? "Não foi possível excluir a tabela de taxas."
        );
        return;
      }

      const remaining = tables.filter((t) => t.id !== deleteTableTarget.id);
      setTables(remaining);
      if (selectedTable?.id === deleteTableTarget.id) {
        setSelectedTableId(remaining[0]?.id ?? 0);
      }
      setFeedback(`Tabela "${deleteTableTarget.name}" excluída.`);
      setDeleteTableTarget(null);
    } catch {
      setErrorBanner("Erro de conexão ao excluir a tabela de taxas.");
    } finally {
      setDeletingTable(false);
    }
  }

  function openCreateRuleModal() {
    if (!selectedTable) return;
    const lastRule = sortedRules[sortedRules.length - 1];
    const suggestedMin =
      lastRule && lastRule.priceMax !== null
        ? Number((lastRule.priceMax + 0.01).toFixed(2))
        : 0;

    setEditingRule(null);
    setRuleForm({
      priceMin: String(suggestedMin),
      priceMax: "",
      commissionRate: String(lastRule?.commissionRate ?? platform.commissionRate),
      fixedFee: String(lastRule?.fixedFee ?? platform.fixedFee),
    });
    setRuleFormError(null);
    setRuleModalOpen(true);
  }

  function openEditRuleModal(rule: FeeRuleDTO) {
    setEditingRule(rule);
    setRuleForm({
      priceMin: String(rule.priceMin),
      priceMax: rule.priceMax !== null ? String(rule.priceMax) : "",
      commissionRate: String(rule.commissionRate),
      fixedFee: String(rule.fixedFee),
    });
    setRuleFormError(null);
    setRuleModalOpen(true);
  }

  async function handleSaveRule(e: FormEvent) {
    e.preventDefault();
    if (!selectedTable) return;
    setRuleFormError(null);
    setFeedback(null);
    setErrorBanner(null);
    setRuleSaving(true);

    try {
      const payload = {
        priceMin: parseDecimal(ruleForm.priceMin),
        priceMax: parseNullableDecimal(ruleForm.priceMax),
        commissionRate: parseDecimal(ruleForm.commissionRate),
        fixedFee: parseDecimal(ruleForm.fixedFee) || 0,
      };

      const url = editingRule
        ? `/api/platforms/${platform.id}/fee-tables/${selectedTable.id}/rules/${editingRule.id}`
        : `/api/platforms/${platform.id}/fee-tables/${selectedTable.id}/rules`;

      const response = await fetch(url, {
        method: editingRule ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setRuleFormError(data.error ?? "Não foi possível salvar a faixa.");
        return;
      }

      const savedRule = data.rule as FeeRuleDTO;
      setTables((prev) =>
        prev.map((table) => {
          if (table.id !== selectedTable.id) return table;
          const nextRules = editingRule
            ? table.rules.map((r) => (r.id === savedRule.id ? savedRule : r))
            : [...table.rules, savedRule];
          return {
            ...table,
            rules: nextRules.sort((a, b) => a.priceMin - b.priceMin),
          };
        })
      );
      setFeedback(
        editingRule ? "Faixa de taxa atualizada." : "Faixa de taxa adicionada."
      );
      setRuleModalOpen(false);
    } catch {
      setRuleFormError("Erro de conexão ao salvar faixa.");
    } finally {
      setRuleSaving(false);
    }
  }

  async function handleDeleteRule() {
    if (!selectedTable || !deleteRuleTarget) return;
    setDeletingRule(true);
    setErrorBanner(null);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/platforms/${platform.id}/fee-tables/${selectedTable.id}/rules/${deleteRuleTarget.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        setErrorBanner(data.error ?? "Não foi possível excluir a faixa.");
        return;
      }

      setTables((prev) =>
        prev.map((table) =>
          table.id === selectedTable.id
            ? {
                ...table,
                rules: table.rules.filter((r) => r.id !== deleteRuleTarget.id),
              }
            : table
        )
      );
      setFeedback("Faixa de taxa removida.");
      setDeleteRuleTarget(null);
    } catch {
      setErrorBanner("Erro de conexão ao excluir a faixa.");
    } finally {
      setDeletingRule(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link
              href="/plataformas"
              className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Voltar para Plataformas
            </Link>
            <span>/</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: platform.color }}
                aria-hidden="true"
              />
              {platform.name}
            </span>
          </div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Percent className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            <span>Taxas Variáveis por Faixa de Preço — {platform.name}</span>
          </h1>
          <p className="text-sm text-slate-600">
            Configure comissões escalonadas, taxas fixas por faixa de valor,
            tetos de programa de frete ou carregue modelos oficiais em 1 clique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <IconHintLink
            href={`/plataformas/${platform.id}/frete`}
            hint="Abrir Custos de Frete desta plataforma"
            icon={<Truck className="h-4 w-4" aria-hidden="true" />}
          />
          <IconHintLink
            href="/calculadora"
            hint="Ir para a Calculadora"
            icon={<Calculator className="h-4 w-4" aria-hidden="true" />}
          />
          {canEdit ? (
            <IconHintButton
              onClick={openCreateTableModal}
              hint="Nova tabela de taxas variável"
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              variant="primary"
              hintPosition="bottom"
              hintAlign="right"
            />
          ) : null}
        </div>
      </div>

      {/* Modelos Oficiais (Presets 1-clique) */}
      {canEdit ? (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5">
              <Sparkles
                className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-indigo-950">
                  Modelos Prontos de Marketplace (Importar em 1 clique)
                </p>
                <p className="text-xs text-indigo-800">
                  Cria automaticamente uma tabela completa editável com todas as
                  faixas oficiais (Shopee 2026 CNPJ/CPF e TikTok Shop Brasil).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {FEE_TABLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={presetLoadingId !== null}
                  onClick={() => handleLoadPreset(preset.id)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:border-indigo-400 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {presetLoadingId === preset.id
                      ? "Importando..."
                      : preset.shortLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          {feedback}
        </p>
      ) : null}

      {errorBanner ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {errorBanner}
        </p>
      ) : null}

      {tables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Percent
            className="mx-auto h-10 w-10 text-slate-300"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-base font-semibold text-slate-800">
            Nenhuma tabela de taxas variáveis cadastrada
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Enquanto não houver tabela selecionada, a plataforma utiliza a
            comissão simples ({platform.commissionRate.toFixed(2)}% +{" "}
            {formatCurrency(platform.fixedFee)}). Use um dos modelos prontos
            acima ou crie uma tabela personalizada.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Lista de tabelas */}
          <div className="space-y-3 lg:col-span-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Tabelas da Plataforma ({tables.length})
            </h2>
            <div className="space-y-2">
              {tables.map((table) => {
                const isSelected = selectedTable?.id === table.id;
                return (
                  <div
                    key={table.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50/50 shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTableId(table.id)}
                        className="flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900">
                            {table.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              table.active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {table.active ? "Ativa" : "Inativa"}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                            {FEE_SELLER_TYPE_LABELS[table.sellerType]}
                          </span>
                          <span>{table.rules.length} faixa(s)</span>
                          {table.extraPercentRate > 0 ? (
                            <span className="text-indigo-700">
                              +{table.extraPercentRate}%
                              {table.extraPercentMaxCap !== null
                                ? ` (teto ${formatCurrency(table.extraPercentMaxCap)})`
                                : ""}
                            </span>
                          ) : null}
                        </div>
                      </button>

                      {canEdit ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <IconHintButton
                            onClick={() => openEditTableModal(table)}
                            hint="Editar tabela"
                            icon={
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            }
                            size="sm"
                          />
                          <IconHintButton
                            onClick={() => setDeleteTableTarget(table)}
                            hint="Excluir tabela"
                            icon={
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            }
                            variant="danger"
                            size="sm"
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detalhes, Faixas e Simulador */}
          {selectedTable ? (
            <div className="space-y-5 lg:col-span-8">
              {/* Resumo de regras especiais da tabela */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {selectedTable.name}
                    </h2>
                    {selectedTable.description ? (
                      <p className="mt-1 text-sm text-slate-600">
                        {selectedTable.description}
                      </p>
                    ) : null}
                  </div>
                  {canEdit ? (
                    <IconHintButton
                      onClick={openCreateRuleModal}
                      hint="Adicionar faixa de preço"
                      icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                      variant="primary"
                      hintAlign="right"
                    />
                  ) : null}
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-[11px] font-medium uppercase text-slate-500">
                      Perfil / Modalidade
                    </p>
                    <p className="text-sm font-semibold text-slate-800">
                      {FEE_SELLER_TYPE_LABELS[selectedTable.sellerType]}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-[11px] font-medium uppercase text-slate-500">
                      Taxa Adicional / Programa Frete
                    </p>
                    <p className="text-sm font-semibold text-slate-800">
                      {selectedTable.extraPercentRate > 0
                        ? `${selectedTable.extraPercentRate.toFixed(2)}%${
                            selectedTable.extraPercentMaxCap !== null
                              ? ` (teto ${formatCurrency(selectedTable.extraPercentMaxCap)})`
                              : ""
                          }`
                        : "Não aplicada"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-[11px] font-medium uppercase text-slate-500">
                      Regra 50% (Itens Baratos)
                    </p>
                    <p className="text-sm font-semibold text-slate-800">
                      {selectedTable.fixedFeeHalfPriceBelow !== null
                        ? `Abaixo de ${formatCurrency(selectedTable.fixedFeeHalfPriceBelow)}`
                        : "Desativada"}
                    </p>
                  </div>
                </div>

                {/* Tabela de Faixas */}
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Faixa de Preço de Venda</th>
                        <th className="px-4 py-2.5 text-right">Comissão (%)</th>
                        <th className="px-4 py-2.5 text-right">Taxa Fixa (R$)</th>
                        <th className="px-4 py-2.5 text-right">Exemplo no Piso</th>
                        {canEdit ? (
                          <th className="px-4 py-2.5 text-right">Ações</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {sortedRules.length === 0 ? (
                        <tr>
                          <td
                            colSpan={canEdit ? 5 : 4}
                            className="px-4 py-8 text-center text-sm text-slate-500"
                          >
                            Nenhuma faixa cadastrada ainda. Clique em &ldquo;+&rdquo;
                            para adicionar a primeira faixa.
                          </td>
                        </tr>
                      ) : (
                        sortedRules.map((rule) => {
                          const samplePrice =
                            rule.priceMin > 0
                              ? rule.priceMin
                              : Math.min(50, rule.priceMax ?? 50);
                          const sampleCalc = resolveFeeForPrice(
                            { meta: selectedTable, rules: selectedTable.rules },
                            samplePrice
                          );
                          return (
                            <tr key={rule.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 font-medium text-slate-900">
                                {formatFeePriceRangeLabel(
                                  rule.priceMin,
                                  rule.priceMax
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right tabular-nums font-medium text-slate-800">
                                {rule.commissionRate.toFixed(2)}%
                              </td>
                              <td className="px-4 py-2.5 text-right tabular-nums font-medium text-slate-800">
                                {formatCurrency(rule.fixedFee)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-xs tabular-nums text-slate-600">
                                {formatCurrency(samplePrice)} →{" "}
                                <span className="font-semibold text-slate-900">
                                  {formatCurrency(sampleCalc.totalFeeValue)}
                                </span>
                              </td>
                              {canEdit ? (
                                <td className="px-4 py-2.5 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <IconHintButton
                                      onClick={() => openEditRuleModal(rule)}
                                      hint="Editar faixa"
                                      icon={
                                        <Pencil
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      }
                                      size="sm"
                                    />
                                    <IconHintButton
                                      onClick={() => setDeleteRuleTarget(rule)}
                                      hint="Excluir faixa"
                                      icon={
                                        <Trash2
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      }
                                      variant="danger"
                                      size="sm"
                                    />
                                  </div>
                                </td>
                              ) : null}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Simulador em Tempo Real */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Simulador de Taxa em Tempo Real
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Informe qualquer valor de venda para testar qual faixa é
                  aplicada e conferir o detalhamento exato da taxa.
                </p>

                <div className="mt-4 grid gap-4 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-4">
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Valor de Venda Simulado (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={simPriceInput}
                      onChange={(e) => setSimPriceInput(e.target.value)}
                      className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-900 tabular-nums"
                    />
                  </div>

                  {simulation ? (
                    <div className="grid grid-cols-2 gap-2.5 sm:col-span-8 sm:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <p className="text-[11px] text-slate-500">Comissão</p>
                        <p className="text-sm font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(simulation.lookup.commissionValue)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {simulation.lookup.commissionRate.toFixed(2)}%
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <p className="text-[11px] text-slate-500">Taxa Fixa</p>
                        <p className="text-sm font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(simulation.lookup.fixedFeeValue)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {simulation.lookup.fixedFeeCappedByHalfPrice
                            ? "Regra 50% do item"
                            : "Valor da faixa"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <p className="text-[11px] text-slate-500">
                          Adicional / Frete
                        </p>
                        <p className="text-sm font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(simulation.lookup.extraFeeValue)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {simulation.lookup.extraFeeCapped
                            ? "Teto atingido"
                            : `${simulation.lookup.extraFeeRate.toFixed(2)}%`}
                        </p>
                      </div>
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2">
                        <p className="text-[11px] font-medium text-indigo-700">
                          Total da Taxa
                        </p>
                        <p className="text-sm font-bold text-indigo-950 tabular-nums">
                          {formatCurrency(simulation.lookup.totalFeeValue)}
                        </p>
                        <p className="text-[11px] text-indigo-700">
                          Efetiva: {simulation.effectiveRate.toFixed(2)}%
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>

                {simulation ? (
                  <p className="mt-3 text-xs text-slate-600">
                    Faixa aplicada:{" "}
                    <span className="font-semibold text-slate-800">
                      {simulation.lookup.priceRangeLabel}
                    </span>{" "}
                    ({simulation.lookup.summaryLabel})
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Modal Criar/Editar Tabela */}
      <ModalDialog
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        titleId={tableModalTitleId}
        title={
          editingTable
            ? "Editar Tabela de Taxas Variáveis"
            : "Nova Tabela de Taxas Variáveis"
        }
        description="Defina o perfil da tabela e eventuais regras globais (adicional % ou teto de 50%)."
      >
        <form onSubmit={handleSaveTable} className="space-y-4">
          {tableFormError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {tableFormError}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nome da tabela *
              </label>
              <input
                type="text"
                required
                value={tableForm.name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setTableForm((prev) => ({
                    ...prev,
                    name: nextName,
                    slug: slugEditedManually ? prev.slug : slugify(nextName),
                  }));
                }}
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Identificador (slug)
              </label>
              <input
                type="text"
                value={tableForm.slug}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setTableForm((prev) => ({ ...prev, slug: e.target.value }));
                }}
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-xs text-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Modalidade do Vendedor
              </label>
              <select
                value={tableForm.sellerType}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    sellerType: e.target.value as FeeSellerType,
                  }))
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="geral">Geral / Padrão</option>
                <option value="cnpj">CNPJ</option>
                <option value="cpf">CPF</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Taxa Adicional % (ex.: 6% frete TikTok)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={tableForm.extraPercentRate}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    extraPercentRate: e.target.value,
                  }))
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Teto da Taxa Adicional (R$ opcional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Ex.: 50.00"
                value={tableForm.extraPercentMaxCap}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    extraPercentMaxCap: e.target.value,
                  }))
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Taxa fixa = 50% do item abaixo de (R$ opcional, ex.: 9.00)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Deixe vazio se não houver teto de 50%"
                value={tableForm.fixedFeeHalfPriceBelow}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    fixedFeeHalfPriceBelow: e.target.value,
                  }))
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Descrição
              </label>
              <textarea
                rows={2}
                value={tableForm.description}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={tableForm.active}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    active: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Tabela ativa na Calculadora</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTableModalOpen(false)}
              className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <SaveButton
              type="submit"
              loading={tableSaving}
              label={
                editingTable
                  ? "Salvar alterações na tabela"
                  : "Criar tabela de taxas"
              }
            />
          </div>
        </form>
      </ModalDialog>

      {/* Modal Criar/Editar Faixa */}
      <ModalDialog
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        titleId={ruleModalTitleId}
        title={
          editingRule ? "Editar Faixa de Taxa" : "Adicionar Faixa de Taxa"
        }
        description="Defina o intervalo de preço de venda e a comissão + taxa fixa aplicada."
      >
        <form onSubmit={handleSaveRule} className="space-y-4">
          {ruleFormError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {ruleFormError}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Preço Mínimo (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={ruleForm.priceMin}
                onChange={(e) =>
                  setRuleForm((prev) => ({ ...prev, priceMin: e.target.value }))
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Preço Máximo (R$ — vazio = sem limite)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Ex.: 79.99"
                value={ruleForm.priceMax}
                onChange={(e) =>
                  setRuleForm((prev) => ({ ...prev, priceMax: e.target.value }))
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Comissão (%) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={ruleForm.commissionRate}
                onChange={(e) =>
                  setRuleForm((prev) => ({
                    ...prev,
                    commissionRate: e.target.value,
                  }))
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Taxa Fixa por Item (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={ruleForm.fixedFee}
                onChange={(e) =>
                  setRuleForm((prev) => ({ ...prev, fixedFee: e.target.value }))
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRuleModalOpen(false)}
              className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <SaveButton
              type="submit"
              loading={ruleSaving}
              label={
                editingRule ? "Salvar alterações na faixa" : "Adicionar faixa"
              }
            />
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTableTarget)}
        title="Excluir tabela de taxas variáveis"
        message={
          deleteTableTarget
            ? `Tem certeza que deseja excluir "${deleteTableTarget.name}"? As tabelas salvas vinculadas passarão a usar a taxa simples da plataforma.`
            : ""
        }
        confirmLabel="Excluir tabela"
        loading={deletingTable}
        onClose={() => setDeleteTableTarget(null)}
        onConfirm={handleDeleteTable}
      />

      <ConfirmDialog
        open={Boolean(deleteRuleTarget)}
        title="Remover faixa de preço"
        message={
          deleteRuleTarget
            ? `Deseja remover a faixa ${formatFeePriceRangeLabel(deleteRuleTarget.priceMin, deleteRuleTarget.priceMax)}?`
            : ""
        }
        confirmLabel="Remover faixa"
        loading={deletingRule}
        onClose={() => setDeleteRuleTarget(null)}
        onConfirm={handleDeleteRule}
      />
    </div>
  );
}
