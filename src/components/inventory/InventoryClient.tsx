"use client";

import {
  ArrowLeftRight,
  Boxes,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Layers,
  PackageMinus,
  PackagePlus,
  Plus,
  QrCode,
  Search,
  Settings2,
  Smartphone,
  Trash2,
  Upload,
  Warehouse,
} from "lucide-react";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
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
import {
  STOCK_COUNT_STATUS_LABELS,
  type StockCountReconciliationRowDTO,
  type StockCountSessionDTO,
} from "@/lib/stock-count";
import { slugify } from "@/lib/validators";

interface InventoryClientProps {
  initialWarehouses: WarehouseDTO[];
  initialBalances: StockBalanceDTO[];
  initialMovements: StockMovementDTO[];
  initialSummaries: ProductStockSummaryDTO[];
  initialCountSessions?: StockCountSessionDTO[];
  canManage: boolean;
  canImport?: boolean;
  canCount?: boolean;
  autoUpdateCostWithCmp?: boolean;
}

type InventoryTab = "saldos" | "kardex" | "depositos" | "balancos";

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
  initialCountSessions = [],
  canManage,
  canImport = false,
  canCount = false,
  autoUpdateCostWithCmp = false,
}: InventoryClientProps) {
  const [warehouses, setWarehouses] =
    useState<WarehouseDTO[]>(initialWarehouses);
  const [balances, setBalances] = useState<StockBalanceDTO[]>(initialBalances);
  const [movements, setMovements] =
    useState<StockMovementDTO[]>(initialMovements);
  const [summaries, setSummaries] =
    useState<ProductStockSummaryDTO[]>(initialSummaries);
  const [countSessions, setCountSessions] =
    useState<StockCountSessionDTO[]>(initialCountSessions);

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

  // Modal QR Code / Nova Contagem Mobile
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrWarehouseId, setQrWarehouseId] = useState<number>(
    initialWarehouses.find((w) => w.isDefault)?.id ??
      initialWarehouses[0]?.id ??
      0
  );
  const [qrTitle, setQrTitle] = useState("");
  const [qrExpiresInHours, setQrExpiresInHours] = useState("24");
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [activeQrSession, setActiveQrSession] =
    useState<StockCountSessionDTO | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [qrMobileUrl, setQrMobileUrl] = useState<string | null>(null);

  // Modal Recuperar Contagem / Conciliação
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reconcileLoading, setReconcileLoading] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [reconcileSession, setReconcileSession] =
    useState<StockCountSessionDTO | null>(null);
  const [reconcileRows, setReconcileRows] = useState<
    StockCountReconciliationRowDTO[]
  >([]);
  const [reconcileUncountedRows, setReconcileUncountedRows] = useState<
    StockCountReconciliationRowDTO[]
  >([]);
  const [reconcileZeroUncounted, setReconcileZeroUncounted] = useState(false);
  const [reconcileOverrides, setReconcileOverrides] = useState<
    Record<number, number>
  >({});
  const [reconcileNotes, setReconcileNotes] = useState("");
  const [reconcileApplying, setReconcileApplying] = useState(false);

  const [cancelCountTarget, setCancelCountTarget] =
    useState<StockCountSessionDTO | null>(null);
  const [cancellingCount, setCancellingCount] = useState(false);

  const moveModalTitleId = useId();
  const configModalTitleId = useId();
  const whModalTitleId = useId();
  const importModalTitleId = useId();
  const qrModalTitleId = useId();
  const reconcileModalTitleId = useId();

  const finishedSessions = useMemo(
    () => countSessions.filter((s) => s.status === "finished"),
    [countSessions]
  );

  const hasOpenCountSession = useMemo(
    () => countSessions.some((s) => s.status === "open" && !s.isExpired),
    [countSessions]
  );

  useEffect(() => {
    if (!hasOpenCountSession && !qrModalOpen) return;

    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const res = await fetch("/api/inventory/counts");
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const nextSessions = (data.sessions ?? []) as StockCountSessionDTO[];
        if (cancelled) return;
        setCountSessions(nextSessions);
        setActiveQrSession((prev) => {
          if (!prev) return prev;
          return nextSessions.find((s) => s.id === prev.id) ?? prev;
        });
      } catch {
        // Ignora oscilação momentânea no polling
      }
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [hasOpenCountSession, qrModalOpen]);

  const effectiveReconcileRows = useMemo(() => {
    const base = reconcileZeroUncounted
      ? [...reconcileRows, ...reconcileUncountedRows]
      : reconcileRows;
    return base.map((row) => {
      const hasOverride = Object.prototype.hasOwnProperty.call(
        reconcileOverrides,
        row.productId
      );
      const countedQuantity = hasOverride
        ? Math.max(0, Math.floor(reconcileOverrides[row.productId]))
        : row.countedQuantity;
      const difference = countedQuantity - row.systemQuantity;
      const status: "matched" | "surplus" | "shortage" =
        difference === 0 ? "matched" : difference > 0 ? "surplus" : "shortage";
      return { ...row, countedQuantity, difference, status };
    });
  }, [
    reconcileOverrides,
    reconcileRows,
    reconcileUncountedRows,
    reconcileZeroUncounted,
  ]);

  const reconcileSummary = useMemo(() => {
    let totalUnits = 0;
    let divergentSkus = 0;
    let surplusUnits = 0;
    let shortageUnits = 0;
    for (const row of effectiveReconcileRows) {
      totalUnits += row.countedQuantity;
      if (row.difference !== 0) {
        divergentSkus += 1;
        if (row.difference > 0) surplusUnits += row.difference;
        else shortageUnits += Math.abs(row.difference);
      }
    }
    return {
      totalSkus: effectiveReconcileRows.length,
      totalUnits,
      divergentSkus,
      surplusUnits,
      shortageUnits,
    };
  }, [effectiveReconcileRows]);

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

  function openNewQrModal() {
    const defaultWhId =
      warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? 0;
    setQrWarehouseId(defaultWhId);
    setQrTitle("");
    setQrExpiresInHours("24");
    setQrError(null);
    setActiveQrSession(null);
    setQrCodeDataUrl(null);
    setQrMobileUrl(null);
    setQrModalOpen(true);
  }

  async function handleCreateQrSession(e: FormEvent) {
    e.preventDefault();
    setQrLoading(true);
    setQrError(null);
    try {
      const response = await fetch("/api/inventory/counts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouseId: qrWarehouseId,
          title: qrTitle.trim() || undefined,
          expiresInHours: Number(qrExpiresInHours) || 24,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setQrError(
          data.error ?? "Não foi possível gerar o QR Code da contagem."
        );
        return;
      }

      const created = data.session as StockCountSessionDTO;
      setActiveQrSession(created);
      setQrCodeDataUrl(data.qrCodeDataUrl ?? null);
      setQrMobileUrl(data.mobileUrl ?? null);
      setCountSessions((prev) => [
        created,
        ...prev.filter((s) => s.id !== created.id),
      ]);
    } catch {
      setQrError("Erro de conexão ao gerar QR Code.");
    } finally {
      setQrLoading(false);
    }
  }

  async function openExistingQrSession(session: StockCountSessionDTO) {
    setQrModalOpen(true);
    setQrLoading(true);
    setQrError(null);
    setActiveQrSession(session);
    setQrCodeDataUrl(null);
    setQrMobileUrl(null);

    try {
      const response = await fetch(`/api/inventory/counts/${session.id}`);
      const data = await response.json();
      if (!response.ok) {
        setQrError(data.error ?? "Não foi possível carregar o QR Code.");
        return;
      }
      setActiveQrSession(data.session as StockCountSessionDTO);
      setQrCodeDataUrl(data.qrCodeDataUrl ?? null);
      setQrMobileUrl(data.mobileUrl ?? null);
    } catch {
      setQrError("Erro de conexão ao carregar o QR Code.");
    } finally {
      setQrLoading(false);
    }
  }

  async function openReconcileModal(session: StockCountSessionDTO) {
    setQrModalOpen(false);
    setReconcileOpen(true);
    setReconcileLoading(true);
    setReconcileError(null);
    setReconcileSession(session);
    setReconcileRows([]);
    setReconcileUncountedRows([]);
    setReconcileZeroUncounted(false);
    setReconcileOverrides({});
    setReconcileNotes(session.notes ?? "");

    try {
      const response = await fetch(`/api/inventory/counts/${session.id}`);
      const data = await response.json();
      if (!response.ok) {
        setReconcileError(
          data.error ?? "Não foi possível recuperar os dados da contagem."
        );
        return;
      }
      setReconcileSession(data.session as StockCountSessionDTO);
      setReconcileRows(
        (data.reconciliation?.rows ?? []) as StockCountReconciliationRowDTO[]
      );
      setReconcileUncountedRows(
        (data.uncountedWithStockRows ?? []) as StockCountReconciliationRowDTO[]
      );
    } catch {
      setReconcileError("Erro de conexão ao recuperar contagem.");
    } finally {
      setReconcileLoading(false);
    }
  }

  async function handleApplyCount() {
    if (!reconcileSession) return;
    setReconcileApplying(true);
    setReconcileError(null);
    setFeedback(null);

    try {
      const overridesList = Object.entries(reconcileOverrides).map(
        ([productId, countedQuantity]) => ({
          productId: Number(productId),
          countedQuantity: Math.max(0, Math.floor(countedQuantity)),
        })
      );

      const response = await fetch(
        `/api/inventory/counts/${reconcileSession.id}/apply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            zeroUncounted: reconcileZeroUncounted,
            notes: reconcileNotes.trim() || null,
            overrides: overridesList,
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        setReconcileError(
          data.error ?? "Não foi possível aplicar o balanço ao estoque."
        );
        return;
      }

      if (data.snapshot) {
        setWarehouses(data.snapshot.warehouses);
        setBalances(data.snapshot.balances);
        setMovements(data.snapshot.movements);
        setSummaries(data.snapshot.summaries);
      }
      if (data.sessions) {
        setCountSessions(data.sessions as StockCountSessionDTO[]);
      }
      setReconcileOpen(false);
      setFeedback(
        `Balanço aplicado com sucesso! ${data.appliedCount} saldo(s) atualizado(s) e ${data.movementsCreated} lançamento(s) de ajuste no Kardex.`
      );
    } catch {
      setReconcileError("Erro de conexão ao aplicar balanço.");
    } finally {
      setReconcileApplying(false);
    }
  }

  async function handleConfirmCancelCount() {
    if (!cancelCountTarget) return;
    setCancellingCount(true);
    setErrorBanner(null);

    try {
      const response = await fetch(
        `/api/inventory/counts/${cancelCountTarget.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        setErrorBanner(data.error ?? "Não foi possível cancelar a contagem.");
        return;
      }
      const updated = data.session as StockCountSessionDTO;
      setCountSessions((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
      if (activeQrSession?.id === updated.id) {
        setQrModalOpen(false);
      }
      setCancelCountTarget(null);
      setFeedback(`Contagem "${updated.title}" cancelada.`);
    } catch {
      setErrorBanner("Erro de conexão ao cancelar contagem.");
    } finally {
      setCancellingCount(false);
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

        {canManage || canImport || canCount ? (
          <div className="flex flex-wrap items-center gap-2">
            {canCount ? (
              <IconHintButton
                onClick={openNewQrModal}
                hint="Contagem Mobile / Balanço (QR Code)"
                icon={<QrCode className="h-4 w-4" aria-hidden="true" />}
                variant="primary"
                hintPosition="bottom"
              />
            ) : null}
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
                variant="secondary"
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

      {finishedSessions.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-950">
                {finishedSessions.length === 1
                  ? `Contagem mobile finalizada: "${finishedSessions[0].title}"`
                  : `${finishedSessions.length} contagens mobile finalizadas aguardando balanço`}
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                {finishedSessions[0].warehouseName} •{" "}
                {finishedSessions[0].totalSkus} SKU(s) •{" "}
                {finishedSessions[0].totalUnits} unidade(s) contadas no celular.
              </p>
            </div>
          </div>

          {canCount ? (
            <button
              type="button"
              onClick={() => void openReconcileModal(finishedSessions[0])}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              <span>Recuperar contagem realizada</span>
            </button>
          ) : null}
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
                {
                  id: "balancos",
                  label: `Balanço Mobile (${countSessions.length})`,
                  icon: QrCode,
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

          {activeTab !== "depositos" && activeTab !== "balancos" ? (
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
        ) : activeTab === "balancos" ? (
          <div className="divide-y divide-slate-200 p-4">
            {countSessions.length === 0 ? (
              <div className="py-10 text-center">
                <QrCode
                  className="mx-auto h-9 w-9 text-slate-300"
                  aria-hidden="true"
                />
                <p className="mt-2 text-sm font-medium text-slate-600">
                  Nenhuma contagem mobile realizada ainda.
                </p>
                {canCount ? (
                  <button
                    type="button"
                    onClick={openNewQrModal}
                    className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700"
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    <span>Gerar QR Code de Contagem</span>
                  </button>
                ) : null}
              </div>
            ) : (
              countSessions.map((session) => {
                const badgeClass =
                  session.status === "finished"
                    ? "bg-emerald-100 text-emerald-800 ring-emerald-300"
                    : session.status === "applied"
                      ? "bg-indigo-50 text-indigo-700 ring-indigo-200"
                      : session.status === "cancelled" || session.isExpired
                        ? "bg-slate-100 text-slate-600 ring-slate-200"
                        : "bg-amber-100 text-amber-800 ring-amber-300";

                const statusLabel =
                  session.status === "open" && session.isExpired
                    ? "QR Code expirado"
                    : STOCK_COUNT_STATUS_LABELS[session.status];

                return (
                  <div
                    key={session.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {session.title}
                        </span>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${badgeClass}`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Depósito: <strong>{session.warehouseName}</strong> •{" "}
                        {session.totalSkus} SKU(s) • {session.totalUnits} un. •
                        Criado em {formatDateTimePtBr(session.createdAt)}
                        {session.appliedAt
                          ? ` • Aplicado em ${formatDateTimePtBr(session.appliedAt)}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {session.status === "open" &&
                      !session.isExpired &&
                      canCount ? (
                        <button
                          type="button"
                          onClick={() => void openExistingQrSession(session)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ver QR Code</span>
                        </button>
                      ) : null}

                      {session.status === "finished" && canCount ? (
                        <button
                          type="button"
                          onClick={() => void openReconcileModal(session)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Recuperar contagem realizada</span>
                        </button>
                      ) : null}

                      {session.status === "applied" ? (
                        <button
                          type="button"
                          onClick={() => void openReconcileModal(session)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <span>Ver resumo</span>
                        </button>
                      ) : null}

                      {(session.status === "open" ||
                        session.status === "finished") &&
                      canCount ? (
                        <IconHintButton
                          onClick={() => setCancelCountTarget(session)}
                          hint="Cancelar contagem"
                          icon={
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                          variant="danger"
                          size="sm"
                          hintAlign="right"
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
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

      {/* Modal QR Code de Contagem Mobile */}
      <ModalDialog
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        titleId={qrModalTitleId}
        title="Contagem de Estoque Mobile (QR Code)"
        description="Gere um link seguro com token único. Ao escanear pelo celular, a câmera abre direto — sem exigir login."
        maxWidthClass="max-w-lg"
      >
        {!activeQrSession ? (
          <form onSubmit={handleCreateQrSession} className="space-y-4">
            {qrError ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {qrError}
              </p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Depósito a ser contado *
                </label>
                <select
                  value={qrWarehouseId}
                  onChange={(e) => setQrWarehouseId(Number(e.target.value))}
                  className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Título / Identificação (opcional)
                </label>
                <input
                  type="text"
                  value={qrTitle}
                  onChange={(e) => setQrTitle(e.target.value)}
                  placeholder="Ex.: Balanço Prateleira A — Dezembro"
                  className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Validade do QR Code
                </label>
                <select
                  value={qrExpiresInHours}
                  onChange={(e) => setQrExpiresInHours(e.target.value)}
                  className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  <option value="4">4 horas</option>
                  <option value="12">12 horas</option>
                  <option value="24">24 horas (padrão)</option>
                  <option value="48">48 horas</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={qrLoading || qrWarehouseId <= 0}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span>{qrLoading ? "Gerando..." : "Gerar QR Code"}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 text-center">
            {qrError ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {qrError}
              </p>
            ) : null}

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-bold text-slate-900">
                {activeQrSession.title}
              </p>
              <p className="text-xs text-slate-500">
                {activeQrSession.warehouseName} •{" "}
                {activeQrSession.totalSkus} SKU(s) •{" "}
                {activeQrSession.totalUnits} un. bipadas
              </p>
            </div>

            {activeQrSession.status === "finished" ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                <CheckCircle2
                  className="mx-auto h-10 w-10 text-emerald-600"
                  aria-hidden="true"
                />
                <p className="mt-2 text-sm font-bold text-emerald-900">
                  Contagem finalizada no celular!
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  {activeQrSession.totalSkus} SKU(s) e{" "}
                  {activeQrSession.totalUnits} unidades prontos para conferência
                  e aplicação ao estoque.
                </p>
                <button
                  type="button"
                  onClick={() => void openReconcileModal(activeQrSession)}
                  className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Recuperar contagem realizada</span>
                </button>
              </div>
            ) : qrCodeDataUrl ? (
              <div className="space-y-3">
                <div className="mx-auto flex w-fit items-center justify-center rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrCodeDataUrl}
                    alt={`QR Code para ${activeQrSession.title}`}
                    className="h-60 w-60"
                  />
                </div>
                <p className="text-xs text-slate-600">
                  Aponte a câmera do <strong>celular</strong> para o QR Code
                  acima. A tela de contagem abrirá direto (somente mobile, sem
                  login).
                </p>
                {qrMobileUrl ? (
                  <p className="truncate rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-[10px] text-slate-500">
                    {qrMobileUrl}
                  </p>
                ) : null}
                <p className="text-[11px] font-medium text-amber-700">
                  Atualização automática a cada 5 segundos — assim que finalizar
                  no celular, o botão &ldquo;Recuperar contagem realizada&rdquo;
                  aparecerá aqui.
                </p>
              </div>
            ) : (
              <p className="py-6 text-sm text-slate-500">
                Carregando QR Code...
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Modal Recuperar Contagem / Conciliação de Balanço */}
      <ModalDialog
        open={reconcileOpen}
        onClose={() => setReconcileOpen(false)}
        titleId={reconcileModalTitleId}
        title={
          reconcileSession?.status === "applied"
            ? `Resumo do Balanço — ${reconcileSession.title}`
            : `Recuperar Contagem — ${reconcileSession?.title ?? ""}`
        }
        description="Confira as quantidades contadas no celular versus o saldo atual do depósito antes de aplicar os ajustes no Kardex."
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4">
          {reconcileError ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {reconcileError}
            </p>
          ) : null}

          {reconcileLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Recuperando itens contados no celular...
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                  SKUs na conciliação: {reconcileSummary.totalSkus}
                </span>
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700">
                  Unidades contadas: {reconcileSummary.totalUnits}
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
                  Divergências: {reconcileSummary.divergentSkus}
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                  Sobras: +{reconcileSummary.surplusUnits}
                </span>
                <span className="rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
                  Faltas: -{reconcileSummary.shortageUnits}
                </span>
              </div>

              {reconcileSession?.status === "finished" &&
              reconcileUncountedRows.length > 0 ? (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                  <input
                    type="checkbox"
                    checked={reconcileZeroUncounted}
                    onChange={(e) =>
                      setReconcileZeroUncounted(e.target.checked)
                    }
                    className="h-4 w-4 rounded border-amber-300 text-amber-600"
                  />
                  <span>
                    Zerar SKUs não bipados neste depósito (
                    <strong>{reconcileUncountedRows.length}</strong> SKU(s) com
                    saldo positivo não apareceram na contagem)
                  </span>
                </label>
              ) : null}

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-left font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2">SKU / Produto</th>
                      <th className="px-3 py-2 text-right">Saldo Sistema</th>
                      <th className="px-3 py-2 text-right">Qtd Contada</th>
                      <th className="px-3 py-2 text-right">Divergência (Δ)</th>
                      <th className="px-3 py-2">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {effectiveReconcileRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-3 py-8 text-center text-slate-500"
                        >
                          Nenhum produto foi bipado nesta contagem.
                        </td>
                      </tr>
                    ) : (
                      effectiveReconcileRows.map((row) => (
                        <tr
                          key={row.productId}
                          className={
                            !row.wasCounted ? "bg-amber-50/30" : undefined
                          }
                        >
                          <td className="px-3 py-2">
                            <span className="font-mono font-semibold text-slate-800">
                              {row.sku}
                            </span>
                            {!row.wasCounted ? (
                              <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                                Não bipado
                              </span>
                            ) : null}
                            <span className="block max-w-xs truncate text-[11px] text-slate-500">
                              {row.name}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {row.systemQuantity}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {reconcileSession?.status === "finished" &&
                            canCount ? (
                              <input
                                type="number"
                                min={0}
                                max={1000000}
                                step={1}
                                value={row.countedQuantity}
                                onChange={(e) =>
                                  setReconcileOverrides((prev) => ({
                                    ...prev,
                                    [row.productId]: Math.max(
                                      0,
                                      Math.floor(Number(e.target.value) || 0)
                                    ),
                                  }))
                                }
                                className="h-8 w-20 rounded-lg border border-slate-300 px-2 text-right font-semibold tabular-nums text-slate-900"
                              />
                            ) : (
                              <span className="font-semibold tabular-nums text-slate-900">
                                {row.countedQuantity}
                              </span>
                            )}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-bold tabular-nums ${
                              row.difference > 0
                                ? "text-emerald-700"
                                : row.difference < 0
                                  ? "text-rose-700"
                                  : "text-slate-500"
                            }`}
                          >
                            {row.difference > 0
                              ? `+${row.difference}`
                              : row.difference}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                row.status === "matched"
                                  ? "bg-slate-100 text-slate-600"
                                  : row.status === "surplus"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {row.status === "matched"
                                ? "Bateu"
                                : row.status === "surplus"
                                  ? "Sobra"
                                  : "Falta"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {reconcileSession?.status === "finished" && canCount ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Observação do Balanço (opcional)
                  </label>
                  <input
                    type="text"
                    value={reconcileNotes}
                    onChange={(e) => setReconcileNotes(e.target.value)}
                    placeholder="Ex.: Inventário físico conferido por equipe manhã"
                    className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setReconcileOpen(false)}
                  className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Fechar
                </button>
                {reconcileSession?.status === "finished" && canCount ? (
                  <button
                    type="button"
                    disabled={
                      reconcileApplying || effectiveReconcileRows.length === 0
                    }
                    onClick={() => void handleApplyCount()}
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {reconcileApplying
                        ? "Aplicando..."
                        : "Aplicar Balanço ao Estoque"}
                    </span>
                  </button>
                ) : null}
              </div>
            </>
          )}
        </div>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(cancelCountTarget)}
        title="Cancelar contagem mobile"
        message={
          cancelCountTarget
            ? `Tem certeza que deseja cancelar a contagem "${cancelCountTarget.title}"? O QR Code deixará de funcionar.`
            : ""
        }
        confirmLabel="Cancelar contagem"
        loading={cancellingCount}
        onClose={() => setCancelCountTarget(null)}
        onConfirm={handleConfirmCancelCount}
      />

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
