"use client";

import {
  ArrowLeft,
  Calculator,
  Copy,
  ExternalLink,
  Info,
  Pencil,
  Plus,
  Trash2,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import type {
  PlatformDTO,
  ProductDTO,
  ShippingCostRuleDTO,
  ShippingTableDTO,
} from "@/lib/serializers";
import {
  findShippingCost,
  formatPriceRange,
  formatWeightRange,
  resolveEffectiveVolumetricConfig,
} from "@/lib/shipping";
import {
  DEFAULT_SYSTEM_PARAMETERS,
  type SystemParametersDTO,
  type VolumetricMode,
} from "@/lib/system-parameters-shared";
import { calculateVolumetricWeight, slugify } from "@/lib/validators";

export interface ExternalShippingTableSummary {
  id: number;
  name: string;
  shippingType: string;
  active: boolean;
  rulesCount: number;
  platformId: number;
  platformName: string;
  platformColor: string;
}

interface ShippingTablesClientProps {
  platform: PlatformDTO;
  initialTables: ShippingTableDTO[];
  otherPlatformsTables?: ExternalShippingTableSummary[];
  products: ProductDTO[];
  systemParameters?: SystemParametersDTO;
  canEdit: boolean;
}

interface TableFormState {
  name: string;
  slug: string;
  description: string;
  reputationLevel: string;
  shippingType: string;
  capHalfPriceBelow: string;
  minCost: string;
  freeShippingMandatoryFrom: string;
  volumetricMode: VolumetricMode;
  volumetricDivisor: string;
  active: boolean;
}

interface RuleFormState {
  weightMinKg: string;
  weightMaxKg: string;
  priceMin: string;
  priceMax: string;
  cost: string;
}

const EMPTY_TABLE_FORM: TableFormState = {
  name: "",
  slug: "",
  description: "",
  reputationLevel: "",
  shippingType: "padrao",
  capHalfPriceBelow: "",
  minCost: "",
  freeShippingMandatoryFrom: "",
  volumetricMode: "global",
  volumetricDivisor: "",
  active: true,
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

function weightRangeKey(minKg: number, maxKg: number | null): string {
  return `${minKg}|${maxKg === null ? "null" : maxKg}`;
}

function priceRangeKey(min: number, max: number | null): string {
  return `${min}|${max === null ? "null" : max}`;
}

export function ShippingTablesClient({
  platform,
  initialTables,
  otherPlatformsTables = [],
  products,
  systemParameters = DEFAULT_SYSTEM_PARAMETERS,
  canEdit,
}: ShippingTablesClientProps) {
  const [tables, setTables] = useState<ShippingTableDTO[]>(initialTables);
  const [activeTableId, setActiveTableId] = useState<number | null>(
    initialTables[0]?.id ?? null
  );

  // Simulador
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [simWeight, setSimWeight] = useState<string>(
    products[0] ? String(products[0].weight) : "0.3"
  );
  const [simPrice, setSimPrice] = useState<string>("79.90");

  // Modal Tabela
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<ShippingTableDTO | null>(
    null
  );
  const [tableForm, setTableForm] = useState<TableFormState>(EMPTY_TABLE_FORM);
  const [tableSlugTouched, setTableSlugTouched] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);
  const [savingTable, setSavingTable] = useState(false);

  const [deleteTableTarget, setDeleteTableTarget] =
    useState<ShippingTableDTO | null>(null);
  const [deletingTable, setDeletingTable] = useState(false);
  const [deleteTableError, setDeleteTableError] = useState<string | null>(null);

  // Modal Regra
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<ShippingCostRuleDTO | null>(
    null
  );
  const [ruleForm, setRuleForm] = useState<RuleFormState>({
    weightMinKg: "0",
    weightMaxKg: "0.3",
    priceMin: "0",
    priceMax: "18.99",
    cost: "0",
  });
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [savingRule, setSavingRule] = useState(false);

  const [deleteRuleTarget, setDeleteRuleTarget] =
    useState<ShippingCostRuleDTO | null>(null);
  const [deletingRule, setDeletingRule] = useState(false);
  const [deleteRuleError, setDeleteRuleError] = useState<string | null>(null);

  // Modal Copiar Tabela de Outra Plataforma
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copySourceId, setCopySourceId] = useState<string>(
    otherPlatformsTables[0] ? String(otherPlatformsTables[0].id) : ""
  );
  const [copyName, setCopyName] = useState<string>(
    otherPlatformsTables[0]?.name ?? ""
  );
  const [copyActive, setCopyActive] = useState(true);
  const [copyingTable, setCopyingTable] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copySuccessMessage, setCopySuccessMessage] = useState<string | null>(
    null
  );

  const tableModalTitleId = useId();
  const ruleModalTitleId = useId();
  const copyModalTitleId = useId();

  const activeTable = useMemo(
    () => tables.find((t) => t.id === activeTableId) ?? tables[0] ?? null,
    [tables, activeTableId]
  );

  // Derivar linhas de peso e colunas de preço únicas da tabela ativa
  const { weightRows, priceCols, ruleCellMap } = useMemo(() => {
    if (!activeTable) {
      return {
        weightRows: [] as Array<{
          key: string;
          minKg: number;
          maxKg: number | null;
        }>,
        priceCols: [] as Array<{
          key: string;
          min: number;
          max: number | null;
        }>,
        ruleCellMap: new Map<string, ShippingCostRuleDTO>(),
      };
    }

    const wMap = new Map<
      string,
      { key: string; minKg: number; maxKg: number | null }
    >();
    const pMap = new Map<
      string,
      { key: string; min: number; max: number | null }
    >();
    const cellMap = new Map<string, ShippingCostRuleDTO>();

    for (const rule of activeTable.rules) {
      const wKey = weightRangeKey(rule.weightMinKg, rule.weightMaxKg);
      const pKey = priceRangeKey(rule.priceMin, rule.priceMax);

      if (!wMap.has(wKey)) {
        wMap.set(wKey, {
          key: wKey,
          minKg: rule.weightMinKg,
          maxKg: rule.weightMaxKg,
        });
      }
      if (!pMap.has(pKey)) {
        pMap.set(pKey, {
          key: pKey,
          min: rule.priceMin,
          max: rule.priceMax,
        });
      }
      cellMap.set(`${wKey}__${pKey}`, rule);
    }

    const sortedWeights = Array.from(wMap.values()).sort((a, b) => {
      if (a.minKg !== b.minKg) return a.minKg - b.minKg;
      if (a.maxKg === null) return 1;
      if (b.maxKg === null) return -1;
      return a.maxKg - b.maxKg;
    });

    const sortedPrices = Array.from(pMap.values()).sort((a, b) => {
      if (a.min !== b.min) return a.min - b.min;
      if (a.max === null) return 1;
      if (b.max === null) return -1;
      return a.max - b.max;
    });

    return {
      weightRows: sortedWeights,
      priceCols: sortedPrices,
      ruleCellMap: cellMap,
    };
  }, [activeTable]);

  // Simulador em tempo real
  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id) === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const simResult = useMemo(() => {
    if (!activeTable) return null;
    const weight = parseDecimal(simWeight);
    const price = parseDecimal(simPrice);
    if (!Number.isFinite(weight) || !Number.isFinite(price)) return null;

    return findShippingCost(
      {
        capHalfPriceBelow: activeTable.capHalfPriceBelow,
        minCost: activeTable.minCost,
        freeShippingMandatoryFrom: activeTable.freeShippingMandatoryFrom,
        volumetricMode: activeTable.volumetricMode,
        volumetricDivisor: activeTable.volumetricDivisor,
      },
      activeTable.rules,
      {
        price,
        weightKg: weight,
        widthCm: selectedProduct?.width,
        lengthCm: selectedProduct?.length,
        heightCm: selectedProduct?.height,
        useVolumetricWeight: systemParameters.useVolumetricWeight,
        volumetricDivisor: systemParameters.volumetricDivisor,
      }
    );
  }, [
    activeTable,
    simWeight,
    simPrice,
    selectedProduct,
    systemParameters.useVolumetricWeight,
    systemParameters.volumetricDivisor,
  ]);

  function handleSelectProduct(productId: string) {
    setSelectedProductId(productId);
    const prod = products.find((p) => String(p.id) === productId);
    if (prod) {
      setSimWeight(String(prod.weight));
    }
  }

  // Ações de Tabela
  function openCreateTableModal() {
    setEditingTable(null);
    setTableForm(EMPTY_TABLE_FORM);
    setTableSlugTouched(false);
    setTableError(null);
    setTableModalOpen(true);
  }

  function openEditTableModal(table: ShippingTableDTO) {
    setEditingTable(table);
    setTableForm({
      name: table.name,
      slug: table.slug,
      description: table.description ?? "",
      reputationLevel: table.reputationLevel ?? "",
      shippingType: table.shippingType,
      capHalfPriceBelow:
        table.capHalfPriceBelow !== null ? String(table.capHalfPriceBelow) : "",
      minCost: table.minCost !== null ? String(table.minCost) : "",
      freeShippingMandatoryFrom:
        table.freeShippingMandatoryFrom !== null
          ? String(table.freeShippingMandatoryFrom)
          : "",
      volumetricMode: table.volumetricMode ?? "global",
      volumetricDivisor:
        table.volumetricDivisor !== null && table.volumetricDivisor !== undefined
          ? String(table.volumetricDivisor)
          : "",
      active: table.active,
    });
    setTableSlugTouched(true);
    setTableError(null);
    setTableModalOpen(true);
  }

  async function handleSaveTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTableError(null);

    if (tableForm.name.trim().length < 2) {
      setTableError("Informe um nome com pelo menos 2 caracteres.");
      return;
    }

    const capHalf = parseNullableDecimal(tableForm.capHalfPriceBelow);
    if (capHalf !== null && (!Number.isFinite(capHalf) || capHalf < 0)) {
      setTableError("O limite para teto de 50% deve ser um valor válido.");
      return;
    }

    const minCost = parseNullableDecimal(tableForm.minCost);
    if (minCost !== null && (!Number.isFinite(minCost) || minCost < 0)) {
      setTableError("O piso mínimo de frete deve ser um valor válido.");
      return;
    }

    const freeMandatory = parseNullableDecimal(
      tableForm.freeShippingMandatoryFrom
    );
    if (
      freeMandatory !== null &&
      (!Number.isFinite(freeMandatory) || freeMandatory < 0)
    ) {
      setTableError(
        "O valor de frete grátis obrigatório deve ser um número válido."
      );
      return;
    }

    const customDivisor = tableForm.volumetricDivisor.trim()
      ? Number(tableForm.volumetricDivisor.trim())
      : null;
    if (
      customDivisor !== null &&
      (!Number.isInteger(customDivisor) ||
        customDivisor < 100 ||
        customDivisor > 100000)
    ) {
      setTableError(
        "O divisor de cubagem deve ser um número inteiro entre 100 e 100.000."
      );
      return;
    }

    setSavingTable(true);
    try {
      const url = editingTable
        ? `/api/platforms/${platform.id}/shipping-tables/${editingTable.id}`
        : `/api/platforms/${platform.id}/shipping-tables`;
      const method = editingTable ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tableForm.name.trim(),
          slug: tableForm.slug.trim() || slugify(tableForm.name),
          description: tableForm.description.trim(),
          reputationLevel: tableForm.reputationLevel.trim(),
          shippingType: tableForm.shippingType,
          capHalfPriceBelow: capHalf,
          minCost,
          freeShippingMandatoryFrom: freeMandatory,
          volumetricMode: tableForm.volumetricMode,
          volumetricDivisor: customDivisor,
          active: tableForm.active,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setTableError(data.error ?? "Não foi possível salvar a tabela.");
        return;
      }

      if (editingTable) {
        setTables((prev) =>
          prev.map((item) => (item.id === editingTable.id ? data.table : item))
        );
      } else {
        setTables((prev) => [...prev, data.table]);
        setActiveTableId(data.table.id);
      }

      setTableModalOpen(false);
    } catch {
      setTableError("Erro de comunicação com o servidor.");
    } finally {
      setSavingTable(false);
    }
  }

  async function handleConfirmDeleteTable() {
    if (!deleteTableTarget) return;
    setDeletingTable(true);
    setDeleteTableError(null);

    try {
      const response = await fetch(
        `/api/platforms/${platform.id}/shipping-tables/${deleteTableTarget.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        setDeleteTableError(data.error ?? "Não foi possível excluir a tabela.");
        return;
      }

      const remaining = tables.filter((t) => t.id !== deleteTableTarget.id);
      setTables(remaining);
      if (activeTable?.id === deleteTableTarget.id) {
        setActiveTableId(remaining[0]?.id ?? null);
      }
      setDeleteTableTarget(null);
    } catch {
      setDeleteTableError("Erro de comunicação com o servidor.");
    } finally {
      setDeletingTable(false);
    }
  }

  // Ações de Cópia entre Plataformas
  function openCopyModal() {
    const first = otherPlatformsTables[0];
    setCopySourceId(first ? String(first.id) : "");
    setCopyName(first ? first.name : "");
    setCopyActive(true);
    setCopyError(null);
    setCopyModalOpen(true);
  }

  function handleChangeCopySource(nextSourceId: string) {
    setCopySourceId(nextSourceId);
    const matched = otherPlatformsTables.find(
      (item) => String(item.id) === nextSourceId
    );
    if (matched) {
      setCopyName(matched.name);
    }
  }

  async function handleCopyTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCopyError(null);
    setCopySuccessMessage(null);

    const sourceTableId = Number(copySourceId);
    if (!Number.isInteger(sourceTableId) || sourceTableId <= 0) {
      setCopyError("Selecione uma tabela de frete de origem.");
      return;
    }

    setCopyingTable(true);
    try {
      const response = await fetch(
        `/api/platforms/${platform.id}/shipping-tables/copy`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceTableId,
            name: copyName.trim() || undefined,
            active: copyActive,
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        setCopyError(data.error ?? "Não foi possível copiar a tabela de frete.");
        return;
      }

      const copiedTable = data.table as ShippingTableDTO;
      setTables((prev) => [...prev, copiedTable]);
      setActiveTableId(copiedTable.id);
      setCopyModalOpen(false);
      setCopySuccessMessage(
        `Tabela "${copiedTable.name}" copiada com ${copiedTable.rules.length} faixa(s) para ${platform.name}.`
      );
    } catch {
      setCopyError("Erro de comunicação com o servidor.");
    } finally {
      setCopyingTable(false);
    }
  }

  // Ações de Regra / Célula
  function openCreateRuleModal(defaults?: Partial<RuleFormState>) {
    setEditingRule(null);
    setRuleForm({
      weightMinKg: defaults?.weightMinKg ?? "0",
      weightMaxKg: defaults?.weightMaxKg ?? "0.3",
      priceMin: defaults?.priceMin ?? "0",
      priceMax: defaults?.priceMax ?? "18.99",
      cost: defaults?.cost ?? "",
    });
    setRuleError(null);
    setRuleModalOpen(true);
  }

  function openEditRuleModal(rule: ShippingCostRuleDTO) {
    setEditingRule(rule);
    setRuleForm({
      weightMinKg: String(rule.weightMinKg),
      weightMaxKg: rule.weightMaxKg !== null ? String(rule.weightMaxKg) : "",
      priceMin: String(rule.priceMin),
      priceMax: rule.priceMax !== null ? String(rule.priceMax) : "",
      cost: String(rule.cost),
    });
    setRuleError(null);
    setRuleModalOpen(true);
  }

  async function handleSaveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeTable) return;
    setRuleError(null);

    const weightMinKg = parseDecimal(ruleForm.weightMinKg);
    const weightMaxKg = parseNullableDecimal(ruleForm.weightMaxKg);
    const priceMin = parseDecimal(ruleForm.priceMin);
    const priceMax = parseNullableDecimal(ruleForm.priceMax);
    const cost = parseDecimal(ruleForm.cost);

    if (!Number.isFinite(weightMinKg) || weightMinKg < 0) {
      setRuleError("Informe um peso mínimo válido (>= 0).");
      return;
    }
    if (
      weightMaxKg !== null &&
      (!Number.isFinite(weightMaxKg) || weightMaxKg <= weightMinKg)
    ) {
      setRuleError("O peso máximo deve ser maior que o peso mínimo.");
      return;
    }
    if (!Number.isFinite(priceMin) || priceMin < 0) {
      setRuleError("Informe um preço mínimo válido (>= 0).");
      return;
    }
    if (
      priceMax !== null &&
      (!Number.isFinite(priceMax) || priceMax < priceMin)
    ) {
      setRuleError("O preço máximo deve ser maior ou igual ao preço mínimo.");
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      setRuleError("Informe um custo de frete válido (>= 0).");
      return;
    }

    setSavingRule(true);
    try {
      const url = editingRule
        ? `/api/platforms/${platform.id}/shipping-tables/${activeTable.id}/rules/${editingRule.id}`
        : `/api/platforms/${platform.id}/shipping-tables/${activeTable.id}/rules`;
      const method = editingRule ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weightMinKg,
          weightMaxKg,
          priceMin,
          priceMax,
          cost,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setRuleError(data.error ?? "Não foi possível salvar a faixa de custo.");
        return;
      }

      setTables((prev) =>
        prev.map((table) => {
          if (table.id !== activeTable.id) return table;
          const nextRules = editingRule
            ? table.rules.map((r) => (r.id === editingRule.id ? data.rule : r))
            : [...table.rules, data.rule];
          return { ...table, rules: nextRules };
        })
      );
      setRuleModalOpen(false);
    } catch {
      setRuleError("Erro de comunicação com o servidor.");
    } finally {
      setSavingRule(false);
    }
  }

  async function handleConfirmDeleteRule() {
    if (!activeTable || !deleteRuleTarget) return;
    setDeletingRule(true);
    setDeleteRuleError(null);

    try {
      const response = await fetch(
        `/api/platforms/${platform.id}/shipping-tables/${activeTable.id}/rules/${deleteRuleTarget.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        setDeleteRuleError(data.error ?? "Não foi possível excluir a regra.");
        return;
      }

      setTables((prev) =>
        prev.map((table) =>
          table.id === activeTable.id
            ? {
                ...table,
                rules: table.rules.filter((r) => r.id !== deleteRuleTarget.id),
              }
            : table
        )
      );
      setDeleteRuleTarget(null);
    } catch {
      setDeleteRuleError("Erro de comunicação com o servidor.");
    } finally {
      setDeletingRule(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Breadcrumb */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/plataformas"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voltar para Plataformas</span>
          </Link>

          <div className="mt-2 flex items-center gap-3">
            <span
              className="h-4 w-4 shrink-0 rounded-full border border-slate-200"
              style={{ backgroundColor: platform.color }}
              aria-hidden="true"
            />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Custos de Frete — {platform.name}
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Matrizes de frete por peso (real ou cubado) e faixa de preço de venda.
          </p>
        </div>

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            {otherPlatformsTables.length > 0 ? (
              <button
                type="button"
                onClick={openCopyModal}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copiar de Outra Plataforma</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={openCreateTableModal}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nova Tabela de Frete</span>
            </button>
          </div>
        ) : null}
      </div>

      {copySuccessMessage ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {copySuccessMessage}
        </div>
      ) : null}

      {otherPlatformsTables.length > 0 ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
          <p>
            <strong>Reutilização entre plataformas:</strong> você pode selecionar
            qualquer tabela de outra plataforma diretamente na{" "}
            <Link href="/calculadora" className="font-semibold underline">
              Calculadora
            </Link>{" "}
            (uso compartilhado) ou usar <strong>Copiar de Outra Plataforma</strong>{" "}
            para clonar as faixas e editar de forma independente em {platform.name}.
          </p>
        </div>
      ) : null}

      {/* Seletor de Tabelas */}
      {tables.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Truck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            Nenhuma tabela de frete cadastrada
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Crie uma tabela de frete para definir faixas de peso e preço para{" "}
            {platform.name}
            {otherPlatformsTables.length > 0
              ? ", copie de outra plataforma ou reutilize uma existente direto na Calculadora."
              : "."}
          </p>
          {otherPlatformsTables.length > 0 ? (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {canEdit ? (
                <button
                  type="button"
                  onClick={openCopyModal}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copiar de Outra Plataforma</span>
                </button>
              ) : null}
              <Link
                href="/calculadora"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <Calculator className="h-4 w-4" aria-hidden="true" />
                <span>Reutilizar na Calculadora</span>
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {tables.map((table) => {
              const isSelected = activeTable?.id === table.id;
              return (
                <button
                  key={table.id}
                  type="button"
                  onClick={() => setActiveTableId(table.id)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition ${
                    isSelected
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{table.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      isSelected
                        ? "bg-indigo-500 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {table.rules.length}
                  </span>
                </button>
              );
            })}
          </div>

          {activeTable ? (
            <>
              {/* Metadados da Tabela Ativa */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">
                        {activeTable.name}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          activeTable.active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {activeTable.active ? "Ativa" : "Inativa"}
                      </span>
                      {activeTable.reputationLevel ? (
                        <span className="rounded-md bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          {activeTable.reputationLevel}
                        </span>
                      ) : null}
                    </div>
                    {activeTable.description ? (
                      <p className="text-sm text-slate-600">
                        {activeTable.description}
                      </p>
                    ) : null}
                    {activeTable.capHalfPriceBelow !== null ? (
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Info className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
                        <span>
                          Regra *: produtos abaixo de{" "}
                          {formatCurrency(activeTable.capHalfPriceBelow)} pagam
                          no máximo 50% do preço do produto no envio.
                        </span>
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {activeTable.freeShippingMandatoryFrom !== null ? (
                        <span className="inline-flex rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                          Frete grátis obrigatório &ge;{" "}
                          {formatCurrency(activeTable.freeShippingMandatoryFrom)}
                        </span>
                      ) : null}
                      {activeTable.minCost !== null ? (
                        <span className="inline-flex rounded-md bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          Piso mínimo: {formatCurrency(activeTable.minCost)}
                        </span>
                      ) : null}
                      {(() => {
                        const effectiveVol = resolveEffectiveVolumetricConfig(
                          activeTable,
                          systemParameters
                        );
                        return (
                          <span
                            className={`inline-flex rounded-md px-2.5 py-0.5 text-xs font-medium ${
                              effectiveVol.useVolumetricWeight
                                ? "bg-sky-50 text-sky-700"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {effectiveVol.useVolumetricWeight
                              ? `Peso cubado ativo (÷ ${effectiveVol.volumetricDivisor})`
                              : "Somente peso real (sem cubagem)"}
                            {effectiveVol.source === "global"
                              ? " • padrão"
                              : " • tabela"}
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {canEdit ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openCreateRuleModal()}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Nova Faixa de Custo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditTableModal(activeTable)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Editar Tabela</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTableError(null);
                          setDeleteTableTarget(activeTable);
                        }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Excluir Tabela</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </section>

              {/* Simulador Rápido de Custo de Frete */}
              <section
                aria-label="Simulador de Custo de Frete"
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-center gap-2">
                  <Calculator
                    className="h-4 w-4 text-indigo-600"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Simulador de Frete na Tabela Ativa
                  </h2>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-4">
                  <div className="md:col-span-2">
                    <label
                      htmlFor="sim-product"
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      Produto cadastrado (opcional — aplica cubagem)
                    </label>
                    <select
                      id="sim-product"
                      value={selectedProductId}
                      onChange={(e) => handleSelectProduct(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                    >
                      <option value="">Informar peso manualmente</option>
                      {products.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.sku}
                          {p.ean ? ` • EAN ${p.ean}` : ""} — {p.name} ({p.weight} kg | cubado{" "}
                          {calculateVolumetricWeight(
                            p.width,
                            p.length,
                            p.height,
                            resolveEffectiveVolumetricConfig(
                              activeTable,
                              systemParameters
                            ).volumetricDivisor
                          )}{" "}
                          kg)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sim-weight"
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      Peso físico (kg)
                    </label>
                    <input
                      id="sim-weight"
                      type="text"
                      inputMode="decimal"
                      value={simWeight}
                      onChange={(e) => setSimWeight(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="sim-price"
                      className="mb-1 block text-xs font-medium text-slate-600"
                    >
                      Preço de venda (R$)
                    </label>
                    <input
                      id="sim-price"
                      type="text"
                      inputMode="decimal"
                      value={simPrice}
                      onChange={(e) => setSimPrice(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  {simResult?.matched && simResult.finalCost !== null ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-600">
                        <span className="font-medium text-slate-800">
                          Faixa aplicada:
                        </span>{" "}
                        {simResult.weightRangeLabel} ×{" "}
                        {simResult.priceRangeLabel}
                        {simResult.volumetricWeightKg > 0 ? (
                          <span className="ml-2 text-slate-500">
                            {simResult.volumetricEnabled ? (
                              <>
                                (Peso considerado:{" "}
                                <strong>
                                  {simResult.consideredWeightKg.toFixed(3)} kg
                                </strong>{" "}
                                — maior entre real{" "}
                                {simResult.realWeightKg.toFixed(3)} kg e cubado{" "}
                                {simResult.volumetricWeightKg.toFixed(3)} kg ÷{" "}
                                {simResult.volumetricDivisorUsed})
                              </>
                            ) : (
                              <>
                                (Peso real:{" "}
                                <strong>
                                  {simResult.consideredWeightKg.toFixed(3)} kg
                                </strong>{" "}
                                — peso cubado{" "}
                                {simResult.volumetricWeightKg.toFixed(3)} kg
                                ignorado)
                              </>
                            )}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        {simResult.cappedByHalfPrice &&
                        simResult.baseCost !== null ? (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            Teto 50% aplicado (tabela:{" "}
                            {formatCurrency(simResult.baseCost)})
                          </span>
                        ) : null}
                        <span className="text-lg font-bold text-indigo-700 tabular-nums">
                          {formatCurrency(simResult.finalCost)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Nenhuma regra na tabela ativa corresponde a este peso e
                      preço.
                    </p>
                  )}
                </div>
              </section>

              {/* Matriz Peso × Faixa de Preço */}
              <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Matriz de Custos por Peso e Faixa de Preço
                    </h2>
                    <p className="text-xs text-slate-500">
                      {weightRows.length} faixa(s) de peso ×{" "}
                      {priceCols.length} faixa(s) de preço (
                      {activeTable.rules.length} regra(s))
                      {canEdit
                        ? " — clique em qualquer célula para editar o valor."
                        : ""}
                    </p>
                  </div>

                  {platform.slug === "mercado-livre" ? (
                    <a
                      href="https://vendedores.mercadolivre.com.br/ajuda/40538#produtos-novos-gratis"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      <span>Referência oficial ML (40538)</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>

                {activeTable.rules.length === 0 ? (
                  <div className="px-6 py-12 text-center text-sm text-slate-500">
                    Esta tabela ainda não possui faixas cadastradas. Clique em{" "}
                    <strong>&ldquo;Nova Faixa de Custo&rdquo;</strong> para
                    adicionar a primeira regra.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          <th className="sticky left-0 z-10 min-w-36 border-r border-slate-200 bg-slate-50 px-4 py-3">
                            Peso
                          </th>
                          {priceCols.map((col) => (
                            <th
                              key={col.key}
                              className="min-w-28 whitespace-nowrap px-3 py-3 text-right"
                            >
                              {formatPriceRange(
                                col.min,
                                col.max,
                                activeTable.capHalfPriceBelow
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {weightRows.map((row) => (
                          <tr key={row.key} className="hover:bg-slate-50/70">
                            <th
                              scope="row"
                              className="sticky left-0 z-10 whitespace-nowrap border-r border-slate-200 bg-white px-4 py-2.5 font-semibold text-slate-800"
                            >
                              {formatWeightRange(row.minKg, row.maxKg)}
                            </th>
                            {priceCols.map((col) => {
                              const cellKey = `${row.key}__${col.key}`;
                              const rule = ruleCellMap.get(cellKey);
                              const isHighlighted =
                                rule && simResult?.ruleId === rule.id;

                              if (!rule) {
                                return (
                                  <td
                                    key={cellKey}
                                    className="px-3 py-2 text-right text-slate-300"
                                  >
                                    {canEdit ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openCreateRuleModal({
                                            weightMinKg: String(row.minKg),
                                            weightMaxKg:
                                              row.maxKg !== null
                                                ? String(row.maxKg)
                                                : "",
                                            priceMin: String(col.min),
                                            priceMax:
                                              col.max !== null
                                                ? String(col.max)
                                                : "",
                                            cost: "",
                                          })
                                        }
                                        className="rounded px-2 py-1 text-[11px] text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                                      >
                                        + definir
                                      </button>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                );
                              }

                              return (
                                <td
                                  key={cellKey}
                                  className={`px-3 py-2 text-right tabular-nums ${
                                    isHighlighted
                                      ? "bg-indigo-50 font-bold text-indigo-700"
                                      : "text-slate-700"
                                  }`}
                                >
                                  {canEdit ? (
                                    <button
                                      type="button"
                                      onClick={() => openEditRuleModal(rule)}
                                      className={`w-full rounded-md px-2 py-1 text-right tabular-nums transition ${
                                        isHighlighted
                                          ? "bg-indigo-100 font-bold text-indigo-800 hover:bg-indigo-200"
                                          : "hover:bg-slate-100 hover:text-slate-900"
                                      }`}
                                    >
                                      {formatCurrency(rule.cost)}
                                    </button>
                                  ) : (
                                    formatCurrency(rule.cost)
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          ) : null}
        </>
      )}

      {/* Modal Criar/Editar Tabela */}
      <ModalDialog
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title={
          editingTable
            ? `Editar Tabela: ${editingTable.name}`
            : "Nova Tabela de Frete"
        }
        titleId={tableModalTitleId}
        description={`Configure os metadados da tabela de frete para ${platform.name}.`}
        closedBy="closerequest"
      >
        <form onSubmit={handleSaveTable} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="st-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Nome da Tabela{" "}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id="st-name"
                type="text"
                autoFocus
                required
                value={tableForm.name}
                onChange={(e) => {
                  const next = e.target.value;
                  setTableForm((prev) => ({
                    ...prev,
                    name: next,
                    slug: tableSlugTouched ? prev.slug : slugify(next),
                  }));
                }}
                placeholder="Ex: Produtos Novos — Reputação Amarela"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="st-slug"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Slug identificador
              </label>
              <input
                id="st-slug"
                type="text"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={tableForm.slug}
                onChange={(e) => {
                  setTableSlugTouched(true);
                  setTableForm((prev) => ({ ...prev, slug: e.target.value }));
                }}
                placeholder="produtos-novos-amarela"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="st-type"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Tipo de Frete
              </label>
              <select
                id="st-type"
                value={tableForm.shippingType}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    shippingType: e.target.value,
                  }))
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900"
              >
                <option value="padrao">Padrão</option>
                <option value="frete_gratis_opcional">
                  Frete Grátis Rápido Opcional
                </option>
                <option value="especial">Categoria Especial</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="st-rep"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Reputação / Escopo
              </label>
              <input
                id="st-rep"
                type="text"
                value={tableForm.reputationLevel}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    reputationLevel: e.target.value,
                  }))
                }
                placeholder="Ex: Reputação Verde"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="st-cap"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Teto 50% abaixo de (R$)
              </label>
              <input
                id="st-cap"
                type="text"
                inputMode="decimal"
                value={tableForm.capHalfPriceBelow}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    capHalfPriceBelow: e.target.value,
                  }))
                }
                placeholder="19.00 (opcional)"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="st-min-cost"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Piso mínimo de frete (R$)
              </label>
              <input
                id="st-min-cost"
                type="text"
                inputMode="decimal"
                value={tableForm.minCost}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    minCost: e.target.value,
                  }))
                }
                placeholder="Ex: 12.95 (opcional)"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="st-mandatory-from"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Frete grátis obrigatório a partir de (R$)
              </label>
              <input
                id="st-mandatory-from"
                type="text"
                inputMode="decimal"
                value={tableForm.freeShippingMandatoryFrom}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    freeShippingMandatoryFrom: e.target.value,
                  }))
                }
                placeholder="Ex: 79.00 (opcional)"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="st-volumetric-mode"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Regra de peso cubado
              </label>
              <select
                id="st-volumetric-mode"
                value={tableForm.volumetricMode}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    volumetricMode: e.target.value as VolumetricMode,
                  }))
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900"
              >
                <option value="global">
                  Seguir padrão global (
                  {systemParameters.useVolumetricWeight
                    ? "Cubado ativo"
                    : "Somente peso real"}
                  )
                </option>
                <option value="enabled">Sempre usar peso cubado</option>
                <option value="disabled">Usar apenas peso real</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="st-volumetric-divisor"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Divisor de cubagem (opcional)
              </label>
              <input
                id="st-volumetric-divisor"
                type="number"
                min={100}
                max={100000}
                step={1}
                value={tableForm.volumetricDivisor}
                onChange={(e) =>
                  setTableForm((prev) => ({
                    ...prev,
                    volumetricDivisor: e.target.value,
                  }))
                }
                placeholder={`Padrão global (${systemParameters.volumetricDivisor})`}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="st-desc"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Descrição / Regras
            </label>
            <textarea
              id="st-desc"
              rows={2}
              value={tableForm.description}
              onChange={(e) =>
                setTableForm((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              placeholder="Observações sobre aplicabilidade desta tabela..."
              className="w-full rounded-xl border border-slate-300 p-3 text-slate-900"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <input
              id="st-active"
              type="checkbox"
              checked={tableForm.active}
              onChange={(e) =>
                setTableForm((prev) => ({ ...prev, active: e.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
            />
            <label
              htmlFor="st-active"
              className="text-sm font-medium text-slate-700"
            >
              Tabela ativa
            </label>
          </div>

          <div aria-live="polite">
            {tableError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {tableError}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setTableModalOpen(false)}
              disabled={savingTable}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <SaveButton loading={savingTable} label="Salvar tabela de frete" />
          </div>
        </form>
      </ModalDialog>

      {/* Modal Criar/Editar Regra (Célula) */}
      <ModalDialog
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title={
          editingRule ? "Editar Custo de Frete" : "Adicionar Faixa de Custo"
        }
        titleId={ruleModalTitleId}
        description="Defina os limites da faixa de peso, faixa de preço e o custo do envio (R$)."
        closedBy="closerequest"
      >
        <form onSubmit={handleSaveRule} className="space-y-4" noValidate>
          <fieldset className="rounded-xl border border-slate-200 p-3.5">
            <legend className="px-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              Faixa de Peso (kg)
            </legend>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="rule-wmin"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Peso mínimo (kg) *
                </label>
                <input
                  id="rule-wmin"
                  type="text"
                  inputMode="decimal"
                  required
                  value={ruleForm.weightMinKg}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      weightMinKg: e.target.value,
                    }))
                  }
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="rule-wmax"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Peso máximo (kg) — vazio = sem limite
                </label>
                <input
                  id="rule-wmax"
                  type="text"
                  inputMode="decimal"
                  value={ruleForm.weightMaxKg}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      weightMaxKg: e.target.value,
                    }))
                  }
                  placeholder="Ex: 0.3 ou vazio"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-slate-900"
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="rounded-xl border border-slate-200 p-3.5">
            <legend className="px-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              Faixa de Preço do Produto (R$)
            </legend>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="rule-pmin"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Preço mínimo (R$) *
                </label>
                <input
                  id="rule-pmin"
                  type="text"
                  inputMode="decimal"
                  required
                  value={ruleForm.priceMin}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      priceMin: e.target.value,
                    }))
                  }
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="rule-pmax"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Preço máximo (R$) — vazio = sem limite
                </label>
                <input
                  id="rule-pmax"
                  type="text"
                  inputMode="decimal"
                  value={ruleForm.priceMax}
                  onChange={(e) =>
                    setRuleForm((prev) => ({
                      ...prev,
                      priceMax: e.target.value,
                    }))
                  }
                  placeholder="Ex: 18.99 ou vazio"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-slate-900"
                />
              </div>
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="rule-cost"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Custo do Frete (R$){" "}
              <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <input
              id="rule-cost"
              type="text"
              inputMode="decimal"
              autoFocus
              required
              value={ruleForm.cost}
              onChange={(e) =>
                setRuleForm((prev) => ({ ...prev, cost: e.target.value }))
              }
              placeholder="Ex: 12.95"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
            />
          </div>

          <div aria-live="polite">
            {ruleError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {ruleError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            {editingRule ? (
              <button
                type="button"
                onClick={() => {
                  setRuleModalOpen(false);
                  setDeleteRuleError(null);
                  setDeleteRuleTarget(editingRule);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Excluir Faixa</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                disabled={savingRule}
                className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <SaveButton loading={savingRule} label="Salvar custo de frete" />
            </div>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTableTarget)}
        onClose={() => setDeleteTableTarget(null)}
        onConfirm={handleConfirmDeleteTable}
        title="Excluir tabela de frete"
        message={
          deleteTableTarget
            ? `Tem certeza que deseja excluir a tabela "${deleteTableTarget.name}" e todas as suas ${deleteTableTarget.rules.length} regra(s)?`
            : ""
        }
        loading={deletingTable}
        error={deleteTableError}
      />

      <ConfirmDialog
        open={Boolean(deleteRuleTarget)}
        onClose={() => setDeleteRuleTarget(null)}
        onConfirm={handleConfirmDeleteRule}
        title="Excluir faixa de frete"
        message={
          deleteRuleTarget
            ? `Tem certeza que deseja excluir a regra (${formatWeightRange(
                deleteRuleTarget.weightMinKg,
                deleteRuleTarget.weightMaxKg
              )} × ${formatPriceRange(
                deleteRuleTarget.priceMin,
                deleteRuleTarget.priceMax
              )})?`
            : ""
        }
        loading={deletingRule}
        error={deleteRuleError}
      />

      {/* Modal Copiar Tabela de Outra Plataforma */}
      <ModalDialog
        open={copyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title="Copiar Tabela de Outra Plataforma"
        titleId={copyModalTitleId}
        description={`Clona a tabela e todas as faixas de peso/preço para ${platform.name}.`}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCopyTable} className="space-y-4">
          <div>
            <label
              htmlFor="copy-source-table"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Tabela de Origem{" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <select
              id="copy-source-table"
              required
              value={copySourceId}
              onChange={(e) => handleChangeCopySource(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              {otherPlatformsTables.length === 0 ? (
                <option value="">Nenhuma tabela disponível</option>
              ) : null}
              {otherPlatformsTables.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.platformName} — {item.name} ({item.rulesCount} faixas)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="copy-table-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Nome da Tabela em {platform.name}{" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              id="copy-table-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={copyName}
              onChange={(e) => setCopyName(e.target.value)}
              placeholder="Nome da nova tabela copiada"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={copyActive}
              onChange={(e) => setCopyActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            <span>Manter tabela ativa imediatamente após a cópia</span>
          </label>

          {copyError ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {copyError}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setCopyModalOpen(false)}
              disabled={copyingTable}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={copyingTable}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>{copyingTable ? "Copiando..." : "Copiar Tabela"}</span>
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
