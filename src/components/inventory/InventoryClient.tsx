"use client";

import {
  ArrowLeftRight,
  Boxes,
  Download,
  FileSpreadsheet,
  History,
  Layers,
  PackageMinus,
  PackagePlus,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  Warehouse,
} from "lucide-react";
import { useId, useMemo, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { IconHintButton } from "@/components/ui/IconActionButton";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import { formatDateTimePtBr } from "@/lib/date-format";
import {
  MOVEMENT_TYPE_LABELS,
  WAREHOUSE_TYPE_LABELS,
  computeEffectiveStockSummary,
  type ProductStockSummaryDTO,
  type StockBalanceDTO,
  type StockMovementDTO,
  type WarehouseDTO,
  type WarehouseType,
} from "@/lib/inventory";
import type { InventoryImportMode } from "@/lib/inventory-import";
import { slugify } from "@/lib/validators";

interface InventoryClientProps {
  initialWarehouses: WarehouseDTO[];
  initialBalances: StockBalanceDTO[];
  initialMovements: StockMovementDTO[];
  initialSummaries: ProductStockSummaryDTO[];
  canManage: boolean;
  canImport?: boolean;
  autoUpdateCostWithCmp?: boolean;
}

type InventoryTab = "saldos" | "kardex" | "depositos";

type MovementKindForm =
  | "PURCHASE_IN"
  | "SALE_OUT"
  | "ADJUSTMENT"
  | "RESERVE"
  | "RELEASE"
  | "TRANSFER";

type ImportRowStatus =
  | "apply"
  | "unchanged"
  | "kit_skipped"
  | "not_found"
  | "invalid"
  | "duplicate_in_file";

interface InventoryImportPreviewRow {
  rowNumber: number;
  sku: string;
  productName: string | null;
  warehouseName: string | null;
  currentOnHand: number | null;
  newOnHand: number | null;
  delta: number | null;
  newMinStock: number | null;
  newSafetyBuffer: number | null;
  unitCost: number | null;
  status: ImportRowStatus;
  message: string;
}

interface InventoryImportSummary {
  total: number;
  validApply: number;
  unchanged: number;
  kitSkipped: number;
  notFound: number;
  invalid: number;
  duplicateInFile: number;
  applied: number;
  movementsCreated: number;
}

function getImportStatusBadge(status: ImportRowStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "apply":
      return {
        label: "Aplicar",
        className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
      };
    case "unchanged":
      return {
        label: "Sem alteração",
        className: "bg-slate-100 text-slate-600 ring-slate-200",
      };
    case "kit_skipped":
      return {
        label: "Kit ignorado",
        className: "bg-violet-50 text-violet-700 ring-violet-200",
      };
    case "not_found":
      return {
        label: "SKU não existe",
        className: "bg-amber-50 text-amber-800 ring-amber-200",
      };
    case "duplicate_in_file":
      return {
        label: "Duplicado",
        className: "bg-amber-50 text-amber-800 ring-amber-200",
      };
    case "invalid":
      return {
        label: "Inválido",
        className: "bg-rose-50 text-rose-700 ring-rose-200",
      };
  }
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function InventoryClient({
  initialWarehouses,
  initialBalances,
  initialMovements,
  initialSummaries,
  canManage,
  canImport = false,
  autoUpdateCostWithCmp = false,
}: InventoryClientProps) {
  const [warehouses, setWarehouses] =
    useState<WarehouseDTO[]>(initialWarehouses);
  const [balances, setBalances] = useState<StockBalanceDTO[]>(initialBalances);
  const [movements, setMovements] =
    useState<StockMovementDTO[]>(initialMovements);
  const [summaries, setSummaries] =
    useState<ProductStockSummaryDTO[]>(initialSummaries);

  const [activeTab, setActiveTab] = useState<InventoryTab>("saldos");
  const [selectedWarehouseFilter, setSelectedWarehouseFilter] =
    useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Modal Movimentação
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [moveProductId, setMoveProductId] = useState<number>(
    initialSummaries[0]?.productId ?? 0
  );
  const [moveWarehouseId, setMoveWarehouseId] = useState<number>(
    initialWarehouses[0]?.id ?? 0
  );
  const [moveDestWarehouseId, setMoveDestWarehouseId] = useState<number>(
    initialWarehouses[1]?.id ?? 0
  );
  const [moveType, setMoveType] = useState<MovementKindForm>("PURCHASE_IN");
  const [moveQuantity, setMoveQuantity] = useState("10");
  const [moveUnitCost, setMoveUnitCost] = useState("");
  const [moveUpdateCost, setMoveUpdateCost] = useState(false);
  const [moveReference, setMoveReference] = useState("");
  const [moveNotes, setMoveNotes] = useState("");
  const [moveSaving, setMoveSaving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  // Modal Mínimo & Buffer
  const [configTarget, setConfigTarget] =
    useState<ProductStockSummaryDTO | null>(null);
  const [configWarehouseId, setConfigWarehouseId] = useState<number>(
    initialWarehouses[0]?.id ?? 0
  );
  const [configMinStock, setConfigMinStock] = useState("0");
  const [configBuffer, setConfigBuffer] = useState("0");
  const [configSaving, setConfigSaving] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);

  // Modal Depósito
  const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
  const [whName, setWhName] = useState("");
  const [whSlug, setWhSlug] = useState("");
  const [whType, setWhType] = useState<WarehouseType>("own");
  const [whDefault, setWhDefault] = useState(false);
  const [whNotes, setWhNotes] = useState("");
  const [whSaving, setWhSaving] = useState(false);
  const [whError, setWhError] = useState<string | null>(null);
  const [deleteWhTarget, setDeleteWhTarget] = useState<WarehouseDTO | null>(
    null
  );
  const [deletingWh, setDeletingWh] = useState(false);

  // Modal Importação de Planilha
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] =
    useState<InventoryImportMode>("set_balance");
  const [importWarehouseId, setImportWarehouseId] = useState<number>(
    initialWarehouses.find((w) => w.isDefault)?.id ??
      initialWarehouses[0]?.id ??
      0
  );
  const [importReference, setImportReference] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<{
    summary: InventoryImportSummary;
    rows: InventoryImportPreviewRow[];
  } | null>(null);

  const moveModalTitleId = useId();
  const configModalTitleId = useId();
  const whModalTitleId = useId();
  const importModalTitleId = useId();

  // Recalcula exibição quando filtra por depósito específico
  const viewSummaries = useMemo(() => {
    const whId =
      selectedWarehouseFilter !== "all"
        ? Number(selectedWarehouseFilter)
        : null;
    if (!whId) return summaries;

    // Recomputa respeitando apenas os saldos do depósito filtrado
    const productSkeletons = summaries.map((s) => ({
      id: s.productId,
      sku: s.sku,
      ean: s.ean,
      name: s.name,
      brand: null,
      category: null,
      supplier: null,
      weight: 1,
      width: null,
      length: null,
      height: null,
      costPrice: s.effectiveCostPrice,
      competitorPrice: null,
      minMarginPercent: null,
      effectiveCostPrice: s.effectiveCostPrice,
      costSource: "base" as const,
      isKit: s.isKit,
      kitItems: [],
      activeNegotiationPrice: null,
      createdAt: "",
      updatedAt: "",
    }));

    const byFilter = computeEffectiveStockSummary(
      productSkeletons,
      balances,
      whId
    );
    const globalById = new Map(summaries.map((s) => [s.productId, s]));
    return byFilter.map((item) => {
      if (item.isKit) {
        return globalById.get(item.productId) ?? item;
      }
      return item;
    });
  }, [balances, selectedWarehouseFilter, summaries]);

  const kpis = useMemo(() => {
    const simpleItems = viewSummaries.filter((s) => !s.isKit);
    const totalUnits = simpleItems.reduce((acc, s) => acc + s.available, 0);
    const totalValue = simpleItems.reduce(
      (acc, s) => acc + s.inventoryValue,
      0
    );
    const lowStock = viewSummaries.filter((s) => s.status === "low_stock").length;
    const outOfStock = viewSummaries.filter(
      (s) => s.status === "out_of_stock"
    ).length;

    return {
      totalSkus: viewSummaries.length,
      totalUnits,
      totalValue,
      lowStock,
      outOfStock,
    };
  }, [viewSummaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return viewSummaries.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        (item.ean?.toLowerCase().includes(q) ?? false) ||
        item.name.toLowerCase().includes(q)
      );
    });
  }, [searchTerm, statusFilter, viewSummaries]);

  const filteredMovements = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const whId =
      selectedWarehouseFilter !== "all"
        ? Number(selectedWarehouseFilter)
        : null;
    return movements.filter((m) => {
      if (whId && m.warehouseId !== whId) return false;
      if (!q) return true;
      return (
        m.productSku.toLowerCase().includes(q) ||
        m.productName.toLowerCase().includes(q) ||
        (m.reference?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [movements, searchTerm, selectedWarehouseFilter]);

  function openMovementModal(
    presetType: MovementKindForm,
    product?: ProductStockSummaryDTO
  ) {
    const defaultWhId =
      warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? 0;
    const altWhId =
      warehouses.find((w) => w.id !== defaultWhId)?.id ?? defaultWhId;

    setMoveType(presetType);
    setMoveProductId(product?.productId ?? summaries[0]?.productId ?? 0);
    setMoveWarehouseId(defaultWhId);
    setMoveDestWarehouseId(altWhId);
    setMoveQuantity(presetType === "ADJUSTMENT" ? "1" : "10");
    setMoveUnitCost(
      product && product.effectiveCostPrice > 0
        ? String(product.effectiveCostPrice)
        : ""
    );
    setMoveUpdateCost(autoUpdateCostWithCmp);
    setMoveReference("");
    setMoveNotes("");
    setMoveError(null);
    setMoveModalOpen(true);
  }

  async function handleSaveMovement(e: FormEvent) {
    e.preventDefault();
    setMoveError(null);
    setFeedback(null);
    setErrorBanner(null);
    setMoveSaving(true);

    try {
      const response = await fetch("/api/inventory/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: moveProductId,
          warehouseId: moveWarehouseId,
          destinationWarehouseId:
            moveType === "TRANSFER" ? moveDestWarehouseId : null,
          type: moveType,
          quantity: Number(moveQuantity),
          unitCost:
            moveType === "PURCHASE_IN" && moveUnitCost.trim() !== ""
              ? Number(moveUnitCost.replace(",", "."))
              : null,
          updateProductCostPrice:
            moveType === "PURCHASE_IN" ? moveUpdateCost : false,
          reference: moveReference.trim() || null,
          notes: moveNotes.trim() || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMoveError(
          data.error ?? "Não foi possível registrar a movimentação."
        );
        return;
      }

      setWarehouses(data.warehouses);
      setBalances(data.balances);
      setMovements(data.movements);
      setSummaries(data.summaries);
      setFeedback("Movimentação de estoque registrada com sucesso.");
      setMoveModalOpen(false);
    } catch {
      setMoveError("Erro de conexão ao registrar movimentação.");
    } finally {
      setMoveSaving(false);
    }
  }

  function openConfigModal(summary: ProductStockSummaryDTO) {
    const defaultWhId =
      selectedWarehouseFilter !== "all"
        ? Number(selectedWarehouseFilter)
        : (warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? 0);
    const existing = balances.find(
      (b) => b.productId === summary.productId && b.warehouseId === defaultWhId
    );
    setConfigTarget(summary);
    setConfigWarehouseId(defaultWhId);
    setConfigMinStock(String(existing?.minStock ?? summary.minStock));
    setConfigBuffer(String(existing?.safetyBuffer ?? summary.safetyBuffer));
    setConfigError(null);
  }

  async function handleSaveBalanceConfig(e: FormEvent) {
    e.preventDefault();
    if (!configTarget) return;
    setConfigSaving(true);
    setConfigError(null);
    setFeedback(null);

    try {
      const response = await fetch("/api/inventory/balances", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: configTarget.productId,
          warehouseId: configWarehouseId,
          minStock: Number(configMinStock) || 0,
          safetyBuffer: Number(configBuffer) || 0,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setConfigError(data.error ?? "Não foi possível salvar os limites.");
        return;
      }

      setWarehouses(data.warehouses);
      setBalances(data.balances);
      setMovements(data.movements);
      setSummaries(data.summaries);
      setFeedback(`Limites de ${configTarget.sku} atualizados.`);
      setConfigTarget(null);
    } catch {
      setConfigError("Erro de conexão ao salvar parâmetros de estoque.");
    } finally {
      setConfigSaving(false);
    }
  }

  async function handleCreateWarehouse(e: FormEvent) {
    e.preventDefault();
    setWhSaving(true);
    setWhError(null);
    setFeedback(null);

    try {
      const response = await fetch("/api/inventory/warehouses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: whName,
          slug: whSlug || slugify(whName),
          type: whType,
          isDefault: whDefault,
          notes: whNotes || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setWhError(data.error ?? "Não foi possível criar o depósito.");
        return;
      }

      const created = data.warehouse as WarehouseDTO;
      setWarehouses((prev) =>
        created.isDefault
          ? [...prev.map((w) => ({ ...w, isDefault: false })), created]
          : [...prev, created]
      );
      setWarehouseModalOpen(false);
      setWhName("");
      setWhSlug("");
      setWhNotes("");
      setFeedback(`Depósito "${created.name}" criado.`);
    } catch {
      setWhError("Erro de conexão ao criar depósito.");
    } finally {
      setWhSaving(false);
    }
  }

  async function handleDeleteWarehouse() {
    if (!deleteWhTarget) return;
    setDeletingWh(true);
    setErrorBanner(null);

    try {
      const response = await fetch(
        `/api/inventory/warehouses/${deleteWhTarget.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        setErrorBanner(data.error ?? "Não foi possível excluir o depósito.");
        return;
      }
      setWarehouses((prev) => prev.filter((w) => w.id !== deleteWhTarget.id));
      setFeedback(`Depósito "${deleteWhTarget.name}" removido.`);
      setDeleteWhTarget(null);
    } catch {
      setErrorBanner("Erro de conexão ao excluir depósito.");
    } finally {
      setDeletingWh(false);
    }
  }

  function openImportModal() {
    const defaultWhId =
      warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? 0;
    setImportWarehouseId(defaultWhId);
    setImportMode("set_balance");
    setImportReference("");
    setImportFile(null);
    setImportPreview(null);
    setImportError(null);
    setImportModalOpen(true);
  }

  async function runImportRequest(dryRun: boolean) {
    if (!importFile) {
      setImportError("Selecione um arquivo .xlsx ou .csv antes de continuar.");
      return;
    }

    setImportLoading(true);
    setImportError(null);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append("file", importFile);
      formData.append("dryRun", String(dryRun));
      formData.append("mode", importMode);
      if (importWarehouseId > 0) {
        formData.append("warehouseId", String(importWarehouseId));
      }
      if (importReference.trim()) {
        formData.append("reference", importReference.trim());
      }

      const response = await fetch("/api/inventory/import", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        setImportError(data.error ?? "Não foi possível processar a planilha.");
        return;
      }

      setImportPreview({
        summary: data.summary,
        rows: data.rows,
      });

      if (!dryRun && data.snapshot) {
        setWarehouses(data.snapshot.warehouses);
        setBalances(data.snapshot.balances);
        setMovements(data.snapshot.movements);
        setSummaries(data.snapshot.summaries);
        setImportModalOpen(false);
        setFeedback(
          `Importação concluída: ${data.summary.applied} SKU(s) atualizado(s) e ${data.summary.movementsCreated} movimentação(ões) registrada(s) no Kardex.`
        );
      }
    } catch {
      setImportError("Erro de conexão ao processar planilha de estoque.");
    } finally {
      setImportLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Boxes className="h-6 w-6 text-indigo-600" aria-hidden="true" />
            <span>Gestão de Estoque</span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-300">
              BETA
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Controle saldos por depósito, explosão automática de kits, Kardex de
            movimentações e buffer de segurança para marketplaces.
          </p>
        </div>

        {canManage || canImport ? (
          <div className="flex flex-wrap items-center gap-2">
            {canManage ? (
              <>
                <IconHintButton
                  onClick={() => openMovementModal("PURCHASE_IN")}
                  hint="Registrar entrada / compra"
                  icon={<PackagePlus className="h-4 w-4" aria-hidden="true" />}
                  variant="emerald"
                  hintPosition="bottom"
                />
                <IconHintButton
                  onClick={() => openMovementModal("SALE_OUT")}
                  hint="Registrar saída / baixa (com explosão de kits)"
                  icon={<PackageMinus className="h-4 w-4" aria-hidden="true" />}
                  variant="amber"
                  hintPosition="bottom"
                />
                <IconHintButton
                  onClick={() => openMovementModal("TRANSFER")}
                  hint="Transferir entre depósitos"
                  icon={<ArrowLeftRight className="h-4 w-4" aria-hidden="true" />}
                  variant="secondary"
                  hintPosition="bottom"
                />
              </>
            ) : null}
            {canImport ? (
              <IconHintButton
                onClick={openImportModal}
                hint="Importar planilha de estoque (.xlsx / .csv)"
                icon={<Upload className="h-4 w-4" aria-hidden="true" />}
                variant="secondary"
                hintPosition="bottom"
                hintAlign={canManage ? "center" : "right"}
              />
            ) : null}
            {canManage ? (
              <IconHintButton
                onClick={() => {
                  setWhError(null);
                  setWarehouseModalOpen(true);
                }}
                hint="Novo depósito"
                icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                variant="primary"
                hintPosition="bottom"
                hintAlign="right"
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">SKUs Monitorados</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalSkus}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Unidades Disponíveis
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalUnits.toLocaleString("pt-BR")}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Valor em Estoque
          </p>
          <p className="mt-1 text-2xl font-bold text-indigo-700 tabular-nums">
            {formatCurrency(kpis.totalValue)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <p className="text-xs font-medium text-amber-800">Estoque Baixo</p>
          <p className="mt-1 text-2xl font-bold text-amber-900 tabular-nums">
            {kpis.lowStock}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 shadow-xs">
          <p className="text-xs font-medium text-rose-800">Sem Estoque</p>
          <p className="mt-1 text-2xl font-bold text-rose-900 tabular-nums">
            {kpis.outOfStock}
          </p>
        </div>
      </div>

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

      {/* Abas + Filtros */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "saldos", label: "Saldos & Kits", icon: Boxes },
                { id: "kardex", label: "Movimentações (Kardex)", icon: History },
                {
                  id: "depositos",
                  label: `Depósitos (${warehouses.length})`,
                  icon: Warehouse,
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
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                    isActive
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab !== "depositos" ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-56">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar SKU, EAN ou produto..."
                  className="min-h-9 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-xs text-slate-900"
                />
              </div>

              <select
                value={selectedWarehouseFilter}
                onChange={(e) => setSelectedWarehouseFilter(e.target.value)}
                className="min-h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-800"
              >
                <option value="all">Todos os depósitos</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={String(w.id)}>
                    {w.name}
                  </option>
                ))}
              </select>

              {activeTab === "saldos" ? (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="min-h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-800"
                >
                  <option value="all">Todas as situações</option>
                  <option value="out_of_stock">Sem estoque</option>
                  <option value="low_stock">Estoque baixo</option>
                  <option value="healthy">Normal</option>
                </select>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Conteúdo das abas */}
        {activeTab === "saldos" ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">SKU / Produto</th>
                  <th className="px-4 py-3 text-right">Físico</th>
                  <th className="px-4 py-3 text-right">Reservado</th>
                  <th className="px-4 py-3 text-right">Disponível</th>
                  <th className="px-4 py-3 text-right">Canal (c/ Buffer)</th>
                  <th className="px-4 py-3 text-right">Mínimo</th>
                  <th className="px-4 py-3 text-right">CMP / Valor</th>
                  <th className="px-4 py-3">Status</th>
                  {canManage ? (
                    <th className="px-4 py-3 text-right">Ações</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredSummaries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManage ? 9 : 8}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      Nenhum produto encontrado para o filtro atual.
                    </td>
                  </tr>
                ) : (
                  filteredSummaries.map((item) => (
                    <tr key={item.productId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-slate-700">
                            {item.sku}
                          </span>
                          {item.isKit ? (
                            <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                              <Layers className="h-3 w-3" aria-hidden="true" />
                              Kit
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs font-medium text-slate-900">
                          {item.name}
                        </p>
                        {item.isKit && item.limitingComponentSku ? (
                          <p className="text-[11px] text-slate-500">
                            Limitado por componente: {item.limitingComponentSku}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {item.onHand}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                        {item.reserved}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                        {item.available}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-indigo-700">
                        {item.channelAvailable}
                        {item.safetyBuffer > 0 ? (
                          <span className="block text-[10px] text-slate-400">
                            -{item.safetyBuffer} buf
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                        {item.minStock}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span className="text-xs font-medium text-slate-800">
                          {formatCurrency(
                            item.averageCost ?? item.effectiveCostPrice
                          )}
                        </span>
                        {!item.isKit ? (
                          <span className="block text-[11px] text-slate-500">
                            {formatCurrency(item.inventoryValue)}
                          </span>
                        ) : (
                          <span className="block text-[10px] text-slate-400">
                            Composição
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            item.status === "out_of_stock"
                              ? "bg-rose-100 text-rose-800"
                              : item.status === "low_stock"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {item.status === "out_of_stock"
                            ? "Sem estoque"
                            : item.status === "low_stock"
                              ? "Estoque baixo"
                              : "Normal"}
                        </span>
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!item.isKit ? (
                              <IconHintButton
                                onClick={() =>
                                  openMovementModal("PURCHASE_IN", item)
                                }
                                hint="Entrada rápida"
                                icon={
                                  <PackagePlus
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                }
                                variant="emerald"
                                size="sm"
                              />
                            ) : null}
                            <IconHintButton
                              onClick={() => openMovementModal("SALE_OUT", item)}
                              hint="Saída / Venda"
                              icon={
                                <PackageMinus
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              }
                              variant="amber"
                              size="sm"
                            />
                            {!item.isKit ? (
                              <IconHintButton
                                onClick={() => openConfigModal(item)}
                                hint="Mínimo e buffer de segurança"
                                icon={
                                  <Settings2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                }
                                size="sm"
                                hintAlign="right"
                              />
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : activeTab === "kardex" ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">SKU / Produto</th>
                  <th className="px-4 py-3">Depósito</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3 text-right">Qtd</th>
                  <th className="px-4 py-3 text-right">Saldo (Ant → Novo)</th>
                  <th className="px-4 py-3">Ref. / Obs.</th>
                  <th className="px-4 py-3">Usuário</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredMovements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      Nenhuma movimentação registrada ainda.
                    </td>
                  </tr>
                ) : (
                  filteredMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTimePtBr(m.createdAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {m.productSku}
                        </span>
                        <p className="text-xs text-slate-800">{m.productName}</p>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">
                        {m.warehouseName}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-slate-700">
                        {MOVEMENT_TYPE_LABELS[m.type] ?? m.type}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                          m.quantityDelta > 0
                            ? "text-emerald-700"
                            : m.quantityDelta < 0
                              ? "text-rose-700"
                              : "text-slate-600"
                        }`}
                      >
                        {m.quantityDelta > 0
                          ? `+${m.quantityDelta}`
                          : m.quantityDelta}
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs tabular-nums text-slate-600">
                        {m.previousBalance} →{" "}
                        <span className="font-semibold text-slate-900">
                          {m.newBalance}
                        </span>
                      </td>
                      <td className="max-w-xs truncate px-4 py-2.5 text-xs text-slate-500">
                        {m.reference ? `[${m.reference}] ` : ""}
                        {m.notes ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        {m.userName ?? "Sistema"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 p-4">
            {warehouses.map((w) => (
              <div
                key={w.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {w.name}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {WAREHOUSE_TYPE_LABELS[w.type]}
                    </span>
                    {w.isDefault ? (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        Padrão
                      </span>
                    ) : null}
                  </div>
                  {w.notes ? (
                    <p className="mt-0.5 text-xs text-slate-500">{w.notes}</p>
                  ) : null}
                </div>

                {canManage && !w.isDefault ? (
                  <IconHintButton
                    onClick={() => setDeleteWhTarget(w)}
                    hint="Excluir depósito"
                    icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                    variant="danger"
                    size="sm"
                    hintAlign="right"
                  />
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Nova Movimentação */}
      <ModalDialog
        open={moveModalOpen}
        onClose={() => setMoveModalOpen(false)}
        titleId={moveModalTitleId}
        title="Registrar Movimentação de Estoque"
        description="Entradas atualizam o saldo (e opcionalmente o Custo Médio Ponderado). Saídas em Kits baixam os componentes automaticamente."
      >
        <form onSubmit={handleSaveMovement} className="space-y-4">
          {moveError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {moveError}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Tipo de Movimentação *
              </label>
              <select
                value={moveType}
                onChange={(e) =>
                  setMoveType(e.target.value as MovementKindForm)
                }
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="PURCHASE_IN">Entrada / Compra</option>
                <option value="SALE_OUT">Saída / Venda (c/ explosão Kit)</option>
                <option value="ADJUSTMENT">Ajuste Manual (+/-)</option>
                <option value="RESERVE">Reservar para Pedido</option>
                <option value="RELEASE">Liberar Reserva</option>
                <option value="TRANSFER">Transferência entre Depósitos</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Produto (SKU) *
              </label>
              <select
                value={moveProductId}
                onChange={(e) => setMoveProductId(Number(e.target.value))}
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {summaries.map((s) => (
                  <option key={s.productId} value={s.productId}>
                    {s.sku} — {s.name} {s.isKit ? "(Kit)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {moveType === "TRANSFER" ? "Depósito de Origem *" : "Depósito *"}
              </label>
              <select
                value={moveWarehouseId}
                onChange={(e) => setMoveWarehouseId(Number(e.target.value))}
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            {moveType === "TRANSFER" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Depósito de Destino *
                </label>
                <select
                  value={moveDestWarehouseId}
                  onChange={(e) =>
                    setMoveDestWarehouseId(Number(e.target.value))
                  }
                  className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {moveType === "ADJUSTMENT"
                    ? "Variação (+/- unidades) *"
                    : "Quantidade *"}
                </label>
                <input
                  type="number"
                  step={1}
                  required
                  value={moveQuantity}
                  onChange={(e) => setMoveQuantity(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
              </div>
            )}

            {moveType === "TRANSFER" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Quantidade a Transferir *
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={moveQuantity}
                  onChange={(e) => setMoveQuantity(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
              </div>
            ) : null}

            {moveType === "PURCHASE_IN" ? (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Custo Unitário desta Entrada (R$ opcional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={moveUnitCost}
                    onChange={(e) => setMoveUnitCost(e.target.value)}
                    className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={moveUpdateCost}
                    onChange={(e) => setMoveUpdateCost(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>
                    Atualizar Preço de Custo base do produto com o novo Custo
                    Médio Ponderado (CMP)
                  </span>
                </label>
              </>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Referência / NF / Pedido
              </label>
              <input
                type="text"
                value={moveReference}
                onChange={(e) => setMoveReference(e.target.value)}
                placeholder="Ex.: NF-1042 ou Pedido MLB-987"
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observação
              </label>
              <input
                type="text"
                value={moveNotes}
                onChange={(e) => setMoveNotes(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMoveModalOpen(false)}
              className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <SaveButton
              type="submit"
              loading={moveSaving}
              label="Registrar movimentação"
            />
          </div>
        </form>
      </ModalDialog>

      {/* Modal Mínimo & Buffer */}
      <ModalDialog
        open={Boolean(configTarget)}
        onClose={() => setConfigTarget(null)}
        titleId={configModalTitleId}
        title={
          configTarget
            ? `Limites de Estoque — ${configTarget.sku}`
            : "Limites de Estoque"
        }
        description="Configure o estoque mínimo (alerta no sininho) e o buffer de segurança retido antes de publicar nos marketplaces."
      >
        <form onSubmit={handleSaveBalanceConfig} className="space-y-4">
          {configError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {configError}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Depósito
              </label>
              <select
                value={configWarehouseId}
                onChange={(e) => setConfigWarehouseId(Number(e.target.value))}
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Estoque Mínimo (Alerta)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={configMinStock}
                onChange={(e) => setConfigMinStock(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Buffer de Segurança (Canais)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={configBuffer}
                onChange={(e) => setConfigBuffer(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfigTarget(null)}
              className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <SaveButton
              type="submit"
              loading={configSaving}
              label="Salvar limites"
            />
          </div>
        </form>
      </ModalDialog>

      {/* Modal Novo Depósito */}
      <ModalDialog
        open={warehouseModalOpen}
        onClose={() => setWarehouseModalOpen(false)}
        titleId={whModalTitleId}
        title="Novo Depósito de Estoque"
        description="Separe seu estoque próprio de operações Full (Mercado Livre Full, Shopee Fulfillment, etc.)."
      >
        <form onSubmit={handleCreateWarehouse} className="space-y-4">
          {whError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {whError}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nome do Depósito *
              </label>
              <input
                type="text"
                required
                value={whName}
                onChange={(e) => {
                  setWhName(e.target.value);
                  setWhSlug(slugify(e.target.value));
                }}
                placeholder="Ex.: Mercado Livre Full"
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Tipo
              </label>
              <select
                value={whType}
                onChange={(e) => setWhType(e.target.value as WarehouseType)}
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="own">Estoque Próprio</option>
                <option value="ml_full">Mercado Livre Full</option>
                <option value="shopee_full">Shopee Fulfillment</option>
                <option value="third_party">Terceirizado</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Slug
              </label>
              <input
                type="text"
                value={whSlug}
                onChange={(e) => setWhSlug(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-xs text-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observações
              </label>
              <input
                type="text"
                value={whNotes}
                onChange={(e) => setWhNotes(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={whDefault}
                onChange={(e) => setWhDefault(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Definir como depósito padrão</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setWarehouseModalOpen(false)}
              className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <SaveButton
              type="submit"
              loading={whSaving}
              label="Criar depósito"
            />
          </div>
        </form>
      </ModalDialog>

      {/* Modal Importação de Planilha */}
      <ModalDialog
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        titleId={importModalTitleId}
        title="Importar Planilha de Estoque"
        description="Baixe o modelo (.xlsx ou .csv), preencha SKUs e quantidades e pré-visualize os ajustes antes de confirmar."
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <FileSpreadsheet
                className="h-4 w-4 text-emerald-600"
                aria-hidden="true"
              />
              <span>
                Colunas aceitas: <strong>SKU</strong>,{" "}
                <strong>Quantidade</strong>, Depósito, Estoque Mínimo, Buffer
                Segurança, Custo Unitário e Observações.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/inventory/template?format=xlsx"
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Modelo .xlsx</span>
              </a>
              <a
                href="/api/inventory/template?format=csv"
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Modelo .csv</span>
              </a>
            </div>
          </div>

          {importError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {importError}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Modo de Importação
              </label>
              <select
                value={importMode}
                onChange={(e) => {
                  setImportMode(e.target.value as InventoryImportMode);
                  setImportPreview(null);
                }}
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="set_balance">Definir Saldo (Inventário)</option>
                <option value="add_purchase">Somar Entrada (Compra)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Depósito Padrão (quando omitido)
              </label>
              <select
                value={importWarehouseId}
                onChange={(e) => {
                  setImportWarehouseId(Number(e.target.value));
                  setImportPreview(null);
                }}
                className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Referência do Lote (opcional)
              </label>
              <input
                type="text"
                value={importReference}
                onChange={(e) => setImportReference(e.target.value)}
                placeholder="Ex.: INV-DEZ-2026 ou NF-1042"
                className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Arquivo (.xlsx ou .csv, até 5 MB) *
              </label>
              <input
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => {
                  setImportFile(e.target.files?.[0] ?? null);
                  setImportPreview(null);
                  setImportError(null);
                }}
                className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
              />
            </div>
          </div>

          {importPreview ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  Prontos para aplicar: {importPreview.summary.validApply}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 ring-1 ring-slate-200">
                  Sem alteração: {importPreview.summary.unchanged}
                </span>
                <span className="rounded-full bg-violet-50 px-2.5 py-1 font-medium text-violet-700 ring-1 ring-violet-200">
                  Kits ignorados: {importPreview.summary.kitSkipped}
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-800 ring-1 ring-amber-200">
                  Não encontrados: {importPreview.summary.notFound}
                </span>
                <span className="rounded-full bg-rose-50 px-2.5 py-1 font-medium text-rose-700 ring-1 ring-rose-200">
                  Inválidos / Duplicados:{" "}
                  {importPreview.summary.invalid +
                    importPreview.summary.duplicateInFile}
                </span>
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-left font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Linha</th>
                      <th className="px-3 py-2">SKU / Produto</th>
                      <th className="px-3 py-2">Depósito</th>
                      <th className="px-3 py-2 text-right">
                        Saldo (Atual → Novo)
                      </th>
                      <th className="px-3 py-2 text-right">Variação</th>
                      <th className="px-3 py-2 text-right">Mín / Buf</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {importPreview.rows.map((row) => {
                      const badge = getImportStatusBadge(row.status);
                      return (
                        <tr
                          key={`${row.rowNumber}-${row.sku}`}
                          className="hover:bg-slate-50/70"
                        >
                          <td className="px-3 py-2 text-slate-500 tabular-nums">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2">
                            <span className="font-mono font-semibold text-slate-800">
                              {row.sku || "—"}
                            </span>
                            {row.productName ? (
                              <span className="block truncate max-w-48 text-[11px] text-slate-500">
                                {row.productName}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 text-slate-700">
                            {row.warehouseName ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                            {row.currentOnHand !== null &&
                            row.newOnHand !== null
                              ? `${row.currentOnHand} → ${row.newOnHand}`
                              : "—"}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-semibold tabular-nums ${
                              (row.delta ?? 0) > 0
                                ? "text-emerald-700"
                                : (row.delta ?? 0) < 0
                                  ? "text-rose-700"
                                  : "text-slate-500"
                            }`}
                          >
                            {row.delta === null
                              ? "—"
                              : row.delta > 0
                                ? `+${row.delta}`
                                : row.delta}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {row.newMinStock !== null ||
                            row.newSafetyBuffer !== null
                              ? `${row.newMinStock ?? 0} / ${row.newSafetyBuffer ?? 0}`
                              : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-slate-500">
                              {row.message}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => runImportRequest(true)}
              disabled={importLoading || !importFile}
              className="min-h-10 rounded-xl border border-indigo-200 bg-indigo-50 px-4 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
            >
              {importLoading ? "Analisando..." : "Pré-visualizar"}
            </button>
            <button
              type="button"
              onClick={() => runImportRequest(false)}
              disabled={
                importLoading ||
                !importFile ||
                !importPreview ||
                importPreview.summary.validApply === 0
              }
              className="min-h-10 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {importLoading
                ? "Aplicando..."
                : `Confirmar Importação (${importPreview?.summary.validApply ?? 0})`}
            </button>
          </div>
        </div>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteWhTarget)}
        title="Excluir depósito"
        message={
          deleteWhTarget
            ? `Tem certeza que deseja excluir o depósito "${deleteWhTarget.name}"?`
            : ""
        }
        confirmLabel="Excluir"
        loading={deletingWh}
        onClose={() => setDeleteWhTarget(null)}
        onConfirm={handleDeleteWarehouse}
      />
    </div>
  );
}
