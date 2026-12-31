"use client";

import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Layers,
  ListChecks,
  PackageX,
  Percent,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  ColumnVisibilityMenu,
  useColumnVisibility,
} from "@/components/ui/ColumnVisibilityMenu";
import { IconHintButton } from "@/components/ui/IconActionButton";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDatePtBr, formatDateTimePtBr } from "@/lib/date-format";
import {
  resolveFeeForPrice,
  type FeeLookupResult,
  type FeeTableCalculationInput,
} from "@/lib/fees";
import {
  calculatePricingRow,
  suggestSalePrice,
  type AdjustmentMode,
} from "@/lib/pricing";
import { evaluatePricingTableStaleness } from "@/lib/pricing-table-health";
import type {
  FeeTableDTO,
  PlatformDTO,
  PricingOptionDTO,
  PricingTableDTO,
  ProductDTO,
  ProductPlatformPriceDTO,
  ShippingTableDTO,
} from "@/lib/serializers";
import {
  resolveEffectiveVolumetricConfig,
  resolvePlatformShippingCost,
  type FreeShippingStatus,
} from "@/lib/shipping";
import {
  DEFAULT_SYSTEM_PARAMETERS,
  formatPricingTargetLabel,
  getDefaultTargetForMode,
  PRICE_ROUNDING_OPTIONS,
  PRICING_MODE_OPTIONS,
  type PricingCalculationMode,
  type SystemParametersDTO,
} from "@/lib/system-parameters-shared";
import type { ColumnDefinition } from "@/lib/table-columns";
import { calculateVolumetricWeight } from "@/lib/validators";

type CalculatorColumnId =
  | "sku"
  | "item"
  | "brand"
  | "weight"
  | "cost"
  | "salePrice"
  | "competitorPrice"
  | "fee"
  | "freight"
  | "otherAdditions"
  | "otherDiscounts"
  | "adsCoupon"
  | "breakEvenAcos"
  | "taxOnCost"
  | "grossProfit"
  | "netProfit"
  | "profitMargin"
  | "markup";

const CALCULATOR_TABLE_COLUMNS: readonly ColumnDefinition<CalculatorColumnId>[] =
  [
    { id: "sku", label: "SKU", defaultVisible: true },
    { id: "item", label: "ITEM", defaultVisible: true },
    { id: "brand", label: "Marca", defaultVisible: false },
    { id: "weight", label: "Peso consid. (kg)", defaultVisible: false },
    { id: "cost", label: "CUSTO", defaultVisible: true },
    { id: "salePrice", label: "Valor VENDA", defaultVisible: true },
    { id: "competitorPrice", label: "Concorrente", defaultVisible: false },
    { id: "fee", label: "TAXA", defaultVisible: true },
    { id: "freight", label: "FRETE", defaultVisible: true },
    { id: "otherAdditions", label: "OUTROS ACRÉSC.", defaultVisible: true },
    { id: "otherDiscounts", label: "OUTROS DESC.", defaultVisible: true },
    { id: "adsCoupon", label: "ADS / CUPOM", defaultVisible: true },
    { id: "breakEvenAcos", label: "ACOS MÁX. / ROAS", defaultVisible: false },
    { id: "taxOnCost", label: "Imposto s/ Custo", defaultVisible: false },
    {
      id: "grossProfit",
      label: "L. BRUTO (Pré impostos)",
      defaultVisible: true,
    },
    { id: "netProfit", label: "LUCRO LÍQ.", defaultVisible: true },
    { id: "profitMargin", label: "% LUCRO", defaultVisible: true },
    { id: "markup", label: "MARKUP", defaultVisible: true },
  ];

const CALCULATOR_COLUMNS_STORAGE_KEY = "precificahub:columns:calculator:v1";

export interface PlatformWithShippingDTO extends PlatformDTO {
  shippingTables: ShippingTableDTO[];
  feeTables?: FeeTableDTO[];
}

interface PricingCalculatorClientProps {
  products: ProductDTO[];
  platforms: PlatformWithShippingDTO[];
  initialSavedPrices: ProductPlatformPriceDTO[];
  initialPricingTables: PricingTableDTO[];
  initialTableTypes: PricingOptionDTO[];
  initialPricingTypes: PricingOptionDTO[];
  initialLoadedTable?: PricingTableDTO | null;
  systemParameters?: SystemParametersDTO;
  canSave: boolean;
  canExport?: boolean;
  canViewFees?: boolean;
  canSimulateAds?: boolean;
}

function parseDecimal(raw: string): number {
  const num = Number(raw.replace(",", ".").trim());
  return Number.isFinite(num) ? num : 0;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function priceKey(platformId: number, productId: number): string {
  return `${platformId}:${productId}`;
}

export function PricingCalculatorClient({
  products,
  platforms,
  initialSavedPrices,
  initialPricingTables,
  initialTableTypes,
  initialPricingTypes,
  initialLoadedTable = null,
  systemParameters = DEFAULT_SYSTEM_PARAMETERS,
  canSave,
  canExport = true,
  canViewFees = false,
  canSimulateAds = false,
}: PricingCalculatorClientProps) {
  const toast = useToast();
  const defaultPlatform =
    platforms.find((p) => p.slug === "mercado-livre") ?? platforms[0] ?? null;

  const matchedInitialTable =
    initialLoadedTable &&
    platforms.some((p) => p.id === initialLoadedTable.platformId)
      ? initialLoadedTable
      : null;

  const startingPlatform = matchedInitialTable
    ? (platforms.find((p) => p.id === matchedInitialTable.platformId) ??
      defaultPlatform)
    : defaultPlatform;

  const startingShippingTableId = matchedInitialTable
    ? matchedInitialTable.shippingTableId !== null &&
      platforms.some((p) =>
        p.shippingTables.some(
          (st) => st.id === matchedInitialTable.shippingTableId
        )
      )
      ? matchedInitialTable.shippingTableId
      : null
    : (startingPlatform?.shippingTables[0]?.id ?? null);

  const startingFeeTableId = matchedInitialTable
    ? matchedInitialTable.feeTableId != null &&
      (startingPlatform?.feeTables?.some(
        (ft) => ft.id === matchedInitialTable.feeTableId
      ) ??
        false)
      ? matchedInitialTable.feeTableId
      : null
    : (startingPlatform?.feeTables?.[0]?.id ?? null);

  const [selectedPlatformId, setSelectedPlatformId] = useState<number>(
    startingPlatform?.id ?? 0
  );
  const [selectedShippingTableId, setSelectedShippingTableId] = useState<
    number | null
  >(startingShippingTableId);
  const [selectedFeeTableId, setSelectedFeeTableId] = useState<number | null>(
    startingFeeTableId
  );

  const [commissionRateInput, setCommissionRateInput] = useState<string>(
    matchedInitialTable
      ? String(matchedInitialTable.commissionRate)
      : startingPlatform
        ? String(startingPlatform.commissionRate)
        : "0"
  );
  const [fixedFeeInput, setFixedFeeInput] = useState<string>(
    matchedInitialTable
      ? String(matchedInitialTable.fixedFee)
      : startingPlatform
        ? String(startingPlatform.fixedFee)
        : "0"
  );
  const startingPricingMode: PricingCalculationMode =
    matchedInitialTable?.pricingMode ?? systemParameters.defaultPricingMode;

  const [pricingMode, setPricingMode] = useState<PricingCalculationMode>(
    startingPricingMode
  );
  const [taxRateOnCostInput, setTaxRateOnCostInput] = useState<string>(
    matchedInitialTable
      ? String(matchedInitialTable.taxRateOnCost)
      : String(systemParameters.defaultTaxRateOnCost)
  );
  const [defaultFreightInput, setDefaultFreightInput] = useState<string>(
    matchedInitialTable ? String(matchedInitialTable.defaultFreight) : "0"
  );
  const [targetMarginInput, setTargetMarginInput] = useState<string>(
    matchedInitialTable
      ? String(matchedInitialTable.targetMargin)
      : String(getDefaultTargetForMode(systemParameters, startingPricingMode))
  );

  // Outros acréscimos e outros descontos (ativáveis/inativáveis)
  const [enableOtherAdditions, setEnableOtherAdditions] = useState<boolean>(
    matchedInitialTable?.enableOtherAdditions ??
      systemParameters.defaultPackagingCost > 0
  );
  const [otherAdditionsType, setOtherAdditionsType] = useState<AdjustmentMode>(
    matchedInitialTable?.otherAdditionsType ?? "fixed"
  );
  const [defaultOtherAdditionsInput, setDefaultOtherAdditionsInput] =
    useState<string>(
      matchedInitialTable
        ? String(matchedInitialTable.defaultOtherAdditions)
        : systemParameters.defaultPackagingCost > 0
          ? String(systemParameters.defaultPackagingCost)
          : "0"
    );

  const [enableOtherDiscounts, setEnableOtherDiscounts] = useState<boolean>(
    matchedInitialTable?.enableOtherDiscounts ?? false
  );
  const [otherDiscountsType, setOtherDiscountsType] = useState<AdjustmentMode>(
    matchedInitialTable?.otherDiscountsType ?? "fixed"
  );
  const [defaultOtherDiscountsInput, setDefaultOtherDiscountsInput] =
    useState<string>(
      matchedInitialTable
        ? String(matchedInitialTable.defaultOtherDiscounts)
        : "0"
    );

  // Simulador de Ads (ACOS / ROAS) e Cupom da Loja
  const [enableAdsCampaign, setEnableAdsCampaign] = useState<boolean>(false);
  const [defaultAdsRateInput, setDefaultAdsRateInput] = useState<string>("0");
  const [adsRateByKey, setAdsRateByKey] = useState<Record<string, string>>({});
  const [couponType, setCouponType] = useState<AdjustmentMode>("fixed");
  const [defaultCouponInput, setDefaultCouponInput] = useState<string>("0");

  // Mapa editável por "platformId:productId"
  const [salePriceInputs, setSalePriceInputs] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    for (const saved of initialSavedPrices) {
      if (
        matchedInitialTable &&
        saved.platformId === matchedInitialTable.platformId
      ) {
        continue;
      }
      map[priceKey(saved.platformId, saved.productId)] = String(
        saved.salePrice
      );
    }
    if (matchedInitialTable) {
      for (const item of matchedInitialTable.items) {
        if (item.salePrice > 0) {
          map[priceKey(matchedInitialTable.platformId, item.productId)] =
            String(item.salePrice);
        }
      }
    }
    return map;
  });

  const [customFreightInputs, setCustomFreightInputs] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    for (const saved of initialSavedPrices) {
      if (
        matchedInitialTable &&
        saved.platformId === matchedInitialTable.platformId
      ) {
        continue;
      }
      if (saved.customFreight !== null) {
        map[priceKey(saved.platformId, saved.productId)] = String(
          saved.customFreight
        );
      }
    }
    if (matchedInitialTable) {
      for (const item of matchedInitialTable.items) {
        if (item.customFreight !== null) {
          map[priceKey(matchedInitialTable.platformId, item.productId)] =
            String(item.customFreight);
        }
      }
    }
    return map;
  });

  const [optionalFreeShippingByKey, setOptionalFreeShippingByKey] = useState<
    Record<string, boolean>
  >(() => {
    const map: Record<string, boolean> = {};
    for (const saved of initialSavedPrices) {
      if (
        matchedInitialTable &&
        saved.platformId === matchedInitialTable.platformId
      ) {
        continue;
      }
      if (saved.offerOptionalFreeShipping) {
        map[priceKey(saved.platformId, saved.productId)] = true;
      }
    }
    if (matchedInitialTable) {
      for (const item of matchedInitialTable.items) {
        if (item.offerOptionalFreeShipping) {
          map[priceKey(matchedInitialTable.platformId, item.productId)] = true;
        }
      }
    }
    return map;
  });

  const [otherAdditionsByKey, setOtherAdditionsByKey] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    if (matchedInitialTable) {
      for (const item of matchedInitialTable.items) {
        if (item.otherAdditions !== null) {
          map[priceKey(matchedInitialTable.platformId, item.productId)] =
            String(item.otherAdditions);
        }
      }
    }
    return map;
  });

  const [otherDiscountsByKey, setOtherDiscountsByKey] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    if (matchedInitialTable) {
      for (const item of matchedInitialTable.items) {
        if (item.otherDiscounts !== null) {
          map[priceKey(matchedInitialTable.platformId, item.productId)] =
            String(item.otherDiscounts);
        }
      }
    }
    return map;
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "simple" | "kit">("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [calcPage, setCalcPage] = useState(1);
  const [calcPageSize, setCalcPageSize] = useState(
    systemParameters.defaultPageSize
  );
  const {
    visibleSet: visibleColumns,
    isVisible: isColVisible,
    toggleColumn,
    showAll: showAllColumns,
    resetDefaults: resetDefaultColumns,
  } = useColumnVisibility(
    CALCULATOR_COLUMNS_STORAGE_KEY,
    CALCULATOR_TABLE_COLUMNS
  );
  const [includedProductIds, setIncludedProductIds] = useState<number[]>(() => {
    const validIds = new Set(products.map((p) => p.id));
    if (matchedInitialTable) {
      return matchedInitialTable.items
        .map((item) => item.productId)
        .filter((id) => validIds.has(id));
    }
    return products.map((p) => p.id);
  });
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [recalculatingActiveTable, setRecalculatingActiveTable] =
    useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modal Escolher Produtos em Massa
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<number[]>([]);
  const [bulkSearchTerm, setBulkSearchTerm] = useState("");
  const [bulkTypeFilter, setBulkTypeFilter] = useState<"all" | "simple" | "kit">(
    "all"
  );
  const [bulkBrandFilter, setBulkBrandFilter] = useState("all");
  const [bulkCategoryFilter, setBulkCategoryFilter] = useState("all");
  const [bulkSupplierFilter, setBulkSupplierFilter] = useState("all");
  const [bulkSelectionFilter, setBulkSelectionFilter] = useState<
    "all" | "selected" | "unselected"
  >("all");
  const [bulkSkuText, setBulkSkuText] = useState("");
  const [bulkSkuFeedback, setBulkSkuFeedback] = useState<string | null>(null);

  const [savedTables, setSavedTables] =
    useState<PricingTableDTO[]>(initialPricingTables);
  const [activePricingTable, setActivePricingTable] =
    useState<PricingTableDTO | null>(matchedInitialTable);

  // Modal Salvar Tabela
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<"create" | "update">("create");
  const [tableNameInput, setTableNameInput] = useState("");
  const [tableDescriptionInput, setTableDescriptionInput] = useState("");
  const [selectedTableTypeId, setSelectedTableTypeId] = useState<number | null>(
    matchedInitialTable?.tableTypeId ?? null
  );
  const [selectedPricingTypeId, setSelectedPricingTypeId] = useState<
    number | null
  >(matchedInitialTable?.pricingTypeId ?? null);
  const [syncPlatformPrices, setSyncPlatformPrices] = useState(true);
  const [saveFormError, setSaveFormError] = useState<string | null>(null);

  // Modal Recuperar Tabelas Salvas
  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const [tableSearchTerm, setTableSearchTerm] = useState("");
  const [tablePlatformFilter, setTablePlatformFilter] = useState<string>("all");
  const [tableTypeFilter, setTableTypeFilter] = useState<string>("all");
  const [pricingTypeFilter, setPricingTypeFilter] = useState<string>("all");
  const [loadingTableId, setLoadingTableId] = useState<number | null>(null);
  const [loadTableError, setLoadTableError] = useState<string | null>(null);
  const [deleteTableTarget, setDeleteTableTarget] =
    useState<PricingTableDTO | null>(null);
  const [deletingTable, setDeletingTable] = useState(false);
  const [deleteTableError, setDeleteTableError] = useState<string | null>(null);

  const searchInputId = useId();
  const saveModalTitleId = useId();
  const loadModalTitleId = useId();
  const bulkModalTitleId = useId();

  const activePlatform = useMemo(
    () =>
      platforms.find((p) => p.id === selectedPlatformId) ??
      platforms[0] ??
      null,
    [platforms, selectedPlatformId]
  );

  const allShippingTablesWithOwner = useMemo(
    () =>
      platforms.flatMap((platform) =>
        platform.shippingTables.map((table) => ({
          table,
          ownerPlatform: platform,
        }))
      ),
    [platforms]
  );

  const activeShippingEntry = useMemo(() => {
    if (selectedShippingTableId === null) return null;
    return (
      allShippingTablesWithOwner.find(
        (entry) => entry.table.id === selectedShippingTableId
      ) ?? null
    );
  }, [allShippingTablesWithOwner, selectedShippingTableId]);

  const activeShippingTable = activeShippingEntry?.table ?? null;
  const activeShippingTableOwner =
    activeShippingEntry?.ownerPlatform ?? activePlatform;

  const isReusedShippingTable = Boolean(
    activeShippingTable &&
      activePlatform &&
      activeShippingTable.platformId !== activePlatform.id
  );

  const optionalFreeShippingTable = useMemo(() => {
    if (!activeShippingTableOwner) return null;
    return (
      activeShippingTableOwner.shippingTables.find(
        (t) => t.shippingType === "frete_gratis_opcional"
      ) ?? null
    );
  }, [activeShippingTableOwner]);

  const effectiveStandardTable = useMemo(() => {
    if (!activeShippingTable) return null;
    if (activeShippingTable.shippingType === "frete_gratis_opcional") {
      return (
        activeShippingTableOwner?.shippingTables.find(
          (t) => t.shippingType === "padrao"
        ) ?? activeShippingTable
      );
    }
    return activeShippingTable;
  }, [activeShippingTable, activeShippingTableOwner]);

  const tableMandatoryFrom =
    effectiveStandardTable?.freeShippingMandatoryFrom ??
    optionalFreeShippingTable?.freeShippingMandatoryFrom ??
    null;
  const mandatoryFreeShippingFrom =
    tableMandatoryFrom !== null
      ? systemParameters.freeShippingMandatoryThreshold
      : null;

  const optionalMinCost = systemParameters.freeShippingMinCost;

  const activePlatformFeeTables = useMemo(
    () => activePlatform?.feeTables ?? [],
    [activePlatform]
  );

  const activeFeeTable = useMemo(() => {
    if (selectedFeeTableId === null) return null;
    return (
      activePlatformFeeTables.find((t) => t.id === selectedFeeTableId) ?? null
    );
  }, [activePlatformFeeTables, selectedFeeTableId]);

  const activeFeeTableInput: FeeTableCalculationInput | null = useMemo(
    () =>
      activeFeeTable
        ? { meta: activeFeeTable, rules: activeFeeTable.rules }
        : null,
    [activeFeeTable]
  );

  const platformsMap = useMemo(
    () => new Map(platforms.map((p) => [p.id, p])),
    [platforms]
  );

  const commissionRate = Math.max(0, parseDecimal(commissionRateInput));
  const fixedFee = Math.max(0, parseDecimal(fixedFeeInput));
  const taxRateOnCost = Math.max(0, parseDecimal(taxRateOnCostInput));
  const defaultFreight = Math.max(0, parseDecimal(defaultFreightInput));
  const targetMargin = parseDecimal(targetMarginInput);
  const defaultOtherAdditions = Math.max(
    0,
    parseDecimal(defaultOtherAdditionsInput)
  );
  const defaultOtherDiscounts = Math.max(
    0,
    parseDecimal(defaultOtherDiscountsInput)
  );
  const defaultAdsRate = Math.max(
    0,
    Math.min(100, parseDecimal(defaultAdsRateInput))
  );
  const defaultCouponValue = Math.max(0, parseDecimal(defaultCouponInput));

  function handleChangePlatform(nextPlatformId: number) {
    const nextPlatform = platforms.find((p) => p.id === nextPlatformId);
    setSelectedPlatformId(nextPlatformId);
    setSelectedShippingTableId(nextPlatform?.shippingTables[0]?.id ?? null);
    setSelectedFeeTableId(nextPlatform?.feeTables?.[0]?.id ?? null);
    setCommissionRateInput(
      nextPlatform ? String(nextPlatform.commissionRate) : "0"
    );
    setFixedFeeInput(nextPlatform ? String(nextPlatform.fixedFee) : "0");
    setStatusMessage(null);
    setErrorMessage(null);
  }

  const includedProductIdSet = useMemo(
    () => new Set(includedProductIds),
    [includedProductIds]
  );

  const availableProductsToAdd = useMemo(
    () => products.filter((p) => !includedProductIdSet.has(p.id)),
    [products, includedProductIdSet]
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

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const volumetricConfig = useMemo(
    () => ({
      useVolumetricWeight: systemParameters.useVolumetricWeight,
      volumetricDivisor: systemParameters.volumetricDivisor,
    }),
    [systemParameters.useVolumetricWeight, systemParameters.volumetricDivisor]
  );

  const effectiveVolumetricInfo = useMemo(
    () =>
      resolveEffectiveVolumetricConfig(
        effectiveStandardTable ?? activeShippingTable,
        volumetricConfig
      ),
    [effectiveStandardTable, activeShippingTable, volumetricConfig]
  );

  const activeTableStaleness = useMemo(() => {
    if (!activePricingTable) return null;
    return evaluatePricingTableStaleness(
      activePricingTable,
      productsById,
      platformsMap,
      volumetricConfig
    );
  }, [activePricingTable, productsById, platformsMap, volumetricConfig]);

  function handleChangePricingMode(nextMode: PricingCalculationMode) {
    setPricingMode(nextMode);
    setTargetMarginInput(
      String(getDefaultTargetForMode(systemParameters, nextMode))
    );
    setErrorMessage(null);
    setStatusMessage(null);
  }

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (!includedProductIdSet.has(p.id)) return false;
      if (typeFilter === "simple" && p.isKit) return false;
      if (typeFilter === "kit" && !p.isKit) return false;
      if (brandFilter !== "all" && (p.brand ?? "") !== brandFilter) return false;
      if (categoryFilter !== "all" && (p.category ?? "") !== categoryFilter) {
        return false;
      }
      if (supplierFilter !== "all" && (p.supplier ?? "") !== supplierFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        (p.ean ?? "").toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.brand ?? "").toLowerCase().includes(q) ||
        (p.category ?? "").toLowerCase().includes(q) ||
        String(p.id) === q
      );
    });
  }, [
    products,
    includedProductIdSet,
    searchTerm,
    typeFilter,
    brandFilter,
    categoryFilter,
    supplierFilter,
  ]);

  const bulkSelectedSet = useMemo(
    () => new Set(bulkSelectedIds),
    [bulkSelectedIds]
  );

  const bulkFilteredProducts = useMemo(() => {
    const q = bulkSearchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (bulkTypeFilter === "simple" && p.isKit) return false;
      if (bulkTypeFilter === "kit" && !p.isKit) return false;
      if (bulkBrandFilter !== "all" && (p.brand ?? "") !== bulkBrandFilter) {
        return false;
      }
      if (
        bulkCategoryFilter !== "all" &&
        (p.category ?? "") !== bulkCategoryFilter
      ) {
        return false;
      }
      if (
        bulkSupplierFilter !== "all" &&
        (p.supplier ?? "") !== bulkSupplierFilter
      ) {
        return false;
      }
      const isSelected = bulkSelectedSet.has(p.id);
      if (bulkSelectionFilter === "selected" && !isSelected) return false;
      if (bulkSelectionFilter === "unselected" && isSelected) return false;
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        (p.ean ?? "").toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.brand ?? "").toLowerCase().includes(q) ||
        (p.category ?? "").toLowerCase().includes(q) ||
        String(p.id) === q
      );
    });
  }, [
    products,
    bulkSearchTerm,
    bulkTypeFilter,
    bulkBrandFilter,
    bulkCategoryFilter,
    bulkSupplierFilter,
    bulkSelectionFilter,
    bulkSelectedSet,
  ]);

  function handleRemoveProductFromTable(productId: number) {
    setIncludedProductIds((prev) => prev.filter((id) => id !== productId));
  }

  function handleAddSingleProduct(productId: number) {
    setIncludedProductIds((prev) =>
      prev.includes(productId) ? prev : [...prev, productId]
    );
  }

  function openBulkProductsModal() {
    setBulkSelectedIds(includedProductIds);
    setBulkSearchTerm("");
    setBulkTypeFilter("all");
    setBulkBrandFilter("all");
    setBulkCategoryFilter("all");
    setBulkSupplierFilter("all");
    setBulkSelectionFilter("all");
    setBulkSkuText("");
    setBulkSkuFeedback(null);
    setBulkModalOpen(true);
  }

  function toggleBulkProduct(productId: number) {
    setBulkSelectedIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  }

  function handleBulkSelectFiltered(select: boolean) {
    const filteredIds = bulkFilteredProducts.map((p) => p.id);
    if (select) {
      setBulkSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    } else {
      const removeSet = new Set(filteredIds);
      setBulkSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    }
  }

  function handleBulkSelectAll(select: boolean) {
    setBulkSelectedIds(select ? products.map((p) => p.id) : []);
  }

  function handleApplyBulkSkuList(mode: "add" | "replace") {
    const rawTokens = bulkSkuText
      .split(/[\n,;\t]+/)
      .map((token) => token.trim())
      .filter((token) => token.length > 0);

    if (rawTokens.length === 0) {
      setBulkSkuFeedback("Cole ao menos um SKU ou EAN para aplicar.");
      return;
    }

    const codeToId = new Map<string, number>();
    for (const p of products) {
      codeToId.set(p.sku.trim().toLowerCase(), p.id);
      if (p.ean) {
        codeToId.set(p.ean.trim().toLowerCase(), p.id);
      }
    }

    const matchedIds: number[] = [];
    const notFoundCodes: string[] = [];

    for (const token of rawTokens) {
      const id = codeToId.get(token.toLowerCase());
      if (id !== undefined) {
        if (!matchedIds.includes(id)) {
          matchedIds.push(id);
        }
      } else {
        notFoundCodes.push(token);
      }
    }

    if (mode === "replace") {
      setBulkSelectedIds(matchedIds);
    } else {
      setBulkSelectedIds((prev) =>
        Array.from(new Set([...prev, ...matchedIds]))
      );
    }

    if (notFoundCodes.length > 0) {
      setBulkSkuFeedback(
        `${matchedIds.length} código(s) localizado(s); ${notFoundCodes.length} não encontrado(s): ${notFoundCodes.slice(0, 5).join(", ")}${notFoundCodes.length > 5 ? "..." : ""}`
      );
    } else {
      setBulkSkuFeedback(
        `${matchedIds.length} código(s) ${mode === "replace" ? "definido(s)" : "adicionado(s)"} na seleção.`
      );
    }
  }

  function handleConfirmBulkProducts() {
    const selectedSet = new Set(bulkSelectedIds);
    const orderedIds = products
      .filter((p) => selectedSet.has(p.id))
      .map((p) => p.id);
    setIncludedProductIds(orderedIds);
    setBulkModalOpen(false);
    setStatusMessage(
      `${orderedIds.length} produto(s) selecionado(s) na tabela atual.`
    );
  }

  const calculatedRows = useMemo(() => {
    if (!activePlatform) return [];

    return filteredProducts.map((product) => {
      const key = priceKey(activePlatform.id, product.id);
      const rawSale = salePriceInputs[key] ?? "";
      const salePrice = Math.max(0, parseDecimal(rawSale));
      const rawCustomFreight = customFreightInputs[key];
      const hasCustomFreight =
        rawCustomFreight !== undefined && rawCustomFreight.trim() !== "";

      const volumetricWeight = calculateVolumetricWeight(
        product.width,
        product.length,
        product.height,
        effectiveVolumetricInfo.volumetricDivisor
      );
      const consideredWeight = effectiveVolumetricInfo.useVolumetricWeight
        ? Math.max(product.weight, volumetricWeight)
        : product.weight;

      let freightValue = defaultFreight;
      let freightHint: string | null = null;
      let cappedByHalfPrice = false;
      let flooredByMinCost = false;
      let freeShippingStatus: FreeShippingStatus = "none";
      const rowOfferOptional =
        activeShippingTable?.shippingType === "frete_gratis_opcional"
          ? true
          : Boolean(optionalFreeShippingByKey[key]);

      if (hasCustomFreight) {
        freightValue = Math.max(0, parseDecimal(rawCustomFreight));
        freightHint = "Frete manual";
      } else if (activeShippingTable) {
        const lookup = resolvePlatformShippingCost({
          standardTable: effectiveStandardTable
            ? {
                meta: {
                  capHalfPriceBelow: effectiveStandardTable.capHalfPriceBelow,
                  minCost: effectiveStandardTable.minCost,
                  freeShippingMandatoryFrom:
                    effectiveStandardTable.freeShippingMandatoryFrom,
                  volumetricMode: effectiveStandardTable.volumetricMode,
                  volumetricDivisor: effectiveStandardTable.volumetricDivisor,
                },
                rules: effectiveStandardTable.rules,
              }
            : null,
          optionalFreeShippingTable: optionalFreeShippingTable
            ? {
                meta: {
                  capHalfPriceBelow:
                    optionalFreeShippingTable.capHalfPriceBelow,
                  minCost: optionalFreeShippingTable.minCost,
                  freeShippingMandatoryFrom:
                    optionalFreeShippingTable.freeShippingMandatoryFrom,
                  volumetricMode: optionalFreeShippingTable.volumetricMode,
                  volumetricDivisor: optionalFreeShippingTable.volumetricDivisor,
                },
                rules: optionalFreeShippingTable.rules,
              }
            : null,
          offerOptionalFreeShipping: rowOfferOptional,
          freeShippingOverrides: {
            mandatoryThreshold: systemParameters.freeShippingMandatoryThreshold,
            minCost: systemParameters.freeShippingMinCost,
          },
          input: {
            price: salePrice,
            weightKg: product.weight,
            widthCm: product.width,
            lengthCm: product.length,
            heightCm: product.height,
            useVolumetricWeight: systemParameters.useVolumetricWeight,
            volumetricDivisor: systemParameters.volumetricDivisor,
          },
        });

        freeShippingStatus = lookup.freeShippingStatus;
        if (lookup.matched && lookup.finalCost !== null) {
          freightValue = lookup.finalCost;
          freightHint = lookup.weightRangeLabel;
          cappedByHalfPrice = lookup.cappedByHalfPrice;
          flooredByMinCost = lookup.flooredByMinCost;
        } else {
          freightHint = "Fora da faixa (frete padrão)";
        }
      }

      const rawOtherAddition = otherAdditionsByKey[key] ?? "";
      const effectiveOtherAddition = enableOtherAdditions
        ? rawOtherAddition.trim() !== ""
          ? Math.max(0, parseDecimal(rawOtherAddition))
          : defaultOtherAdditions
        : 0;
      const rawOtherDiscount = otherDiscountsByKey[key] ?? "";
      const effectiveOtherDiscount = enableOtherDiscounts
        ? rawOtherDiscount.trim() !== ""
          ? Math.max(0, parseDecimal(rawOtherDiscount))
          : defaultOtherDiscounts
        : 0;

      const rawAdsRate = adsRateByKey[key] ?? "";
      const effectiveAdsRate =
        canSimulateAds && enableAdsCampaign
          ? rawAdsRate.trim() !== ""
            ? Math.max(0, Math.min(100, parseDecimal(rawAdsRate)))
            : defaultAdsRate
          : 0;
      const effectiveCouponValue =
        canSimulateAds && enableAdsCampaign ? defaultCouponValue : 0;

      const feeLookup: FeeLookupResult | null =
        activeFeeTableInput && salePrice > 0
          ? resolveFeeForPrice(activeFeeTableInput, salePrice, {
              commissionRate,
              fixedFee,
            })
          : null;

      const calc = calculatePricingRow({
        costPrice: product.effectiveCostPrice,
        salePrice,
        commissionRate,
        fixedFee,
        feeTable: activeFeeTableInput,
        freight: freightValue,
        taxRateOnCost,
        taxBaseMode: systemParameters.taxBaseMode,
        otherAdditions: effectiveOtherAddition,
        otherAdditionsType,
        otherDiscounts: effectiveOtherDiscount,
        otherDiscountsType,
        adsRatePercent: effectiveAdsRate,
        couponValue: effectiveCouponValue,
        couponType,
      });

      return {
        product,
        key,
        rawSale,
        rawCustomFreight: rawCustomFreight ?? "",
        rawOtherAddition,
        rawOtherDiscount,
        rawAdsRate,
        effectiveAdsRate,
        consideredWeight,
        freightHint,
        cappedByHalfPrice,
        flooredByMinCost,
        freeShippingStatus,
        offerOptionalFreeShipping: rowOfferOptional,
        feeLookup,
        ...calc,
      };
    });
  }, [
    activePlatform,
    filteredProducts,
    salePriceInputs,
    customFreightInputs,
    optionalFreeShippingByKey,
    otherAdditionsByKey,
    otherDiscountsByKey,
    adsRateByKey,
    activeShippingTable,
    effectiveStandardTable,
    optionalFreeShippingTable,
    activeFeeTableInput,
    defaultFreight,
    commissionRate,
    fixedFee,
    taxRateOnCost,
    enableOtherAdditions,
    otherAdditionsType,
    defaultOtherAdditions,
    enableOtherDiscounts,
    otherDiscountsType,
    defaultOtherDiscounts,
    canSimulateAds,
    enableAdsCampaign,
    defaultAdsRate,
    defaultCouponValue,
    couponType,
    effectiveVolumetricInfo.useVolumetricWeight,
    effectiveVolumetricInfo.volumetricDivisor,
    systemParameters.useVolumetricWeight,
    systemParameters.volumetricDivisor,
    systemParameters.taxBaseMode,
    systemParameters.freeShippingMandatoryThreshold,
    systemParameters.freeShippingMinCost,
  ]);

  const summary = useMemo(() => {
    const priced = calculatedRows.filter((r) => r.salePrice > 0);
    const positive = priced.filter((r) => r.netProfit > 0).length;
    const negative = priced.filter((r) => r.netProfit < 0).length;
    const avgMargin =
      priced.length > 0
        ? priced.reduce((acc, r) => acc + r.profitMarginPercent, 0) /
          priced.length
        : 0;

    return {
      totalItems: calculatedRows.length,
      pricedCount: priced.length,
      positive,
      negative,
      avgMargin,
    };
  }, [calculatedRows]);

  const calcTotalPages = Math.max(
    1,
    calcPageSize <= 0 ? 1 : Math.ceil(calculatedRows.length / calcPageSize)
  );
  const safeCalcPage = Math.min(calcPage, calcTotalPages);
  const paginatedRows = useMemo(() => {
    if (calcPageSize <= 0) return calculatedRows;
    const start = (safeCalcPage - 1) * calcPageSize;
    return calculatedRows.slice(start, start + calcPageSize);
  }, [calculatedRows, safeCalcPage, calcPageSize]);

  function computeSuggestedPrice(product: ProductDTO): number | null {
    const key = activePlatform ? priceKey(activePlatform.id, product.id) : "";
    const rowOfferOptional =
      activeShippingTable?.shippingType === "frete_gratis_opcional"
        ? true
        : Boolean(optionalFreeShippingByKey[key]);

    const rawOtherAddition = otherAdditionsByKey[key] ?? "";
    const effectiveOtherAddition = enableOtherAdditions
      ? rawOtherAddition.trim() !== ""
        ? Math.max(0, parseDecimal(rawOtherAddition))
        : defaultOtherAdditions
      : 0;
    const rawOtherDiscount = otherDiscountsByKey[key] ?? "";
    const effectiveOtherDiscount = enableOtherDiscounts
      ? rawOtherDiscount.trim() !== ""
        ? Math.max(0, parseDecimal(rawOtherDiscount))
        : defaultOtherDiscounts
      : 0;
    const rawAdsRate = adsRateByKey[key] ?? "";
    const effectiveAdsRate =
      canSimulateAds && enableAdsCampaign
        ? rawAdsRate.trim() !== ""
          ? Math.max(0, Math.min(100, parseDecimal(rawAdsRate)))
          : defaultAdsRate
        : 0;
    const effectiveCouponValue =
      canSimulateAds && enableAdsCampaign ? defaultCouponValue : 0;

    return suggestSalePrice({
      pricingMode,
      costPrice: product.effectiveCostPrice,
      targetValue: targetMargin,
      commissionRate,
      fixedFee,
      feeTable: activeFeeTableInput,
      taxRateOnCost,
      taxBaseMode: systemParameters.taxBaseMode,
      otherAdditions: effectiveOtherAddition,
      otherAdditionsType,
      otherDiscounts: effectiveOtherDiscount,
      otherDiscountsType,
      adsRatePercent: effectiveAdsRate,
      couponValue: effectiveCouponValue,
      couponType,
      fallbackFreight: defaultFreight,
      roundingMode: systemParameters.priceRoundingMode,
      volumetricConfig,
      resolveFreight: activeShippingTable
        ? (candidatePrice) => {
            const lookup = resolvePlatformShippingCost({
              standardTable: effectiveStandardTable
                ? {
                    meta: {
                      capHalfPriceBelow:
                        effectiveStandardTable.capHalfPriceBelow,
                      minCost: effectiveStandardTable.minCost,
                      freeShippingMandatoryFrom:
                        effectiveStandardTable.freeShippingMandatoryFrom,
                      volumetricMode: effectiveStandardTable.volumetricMode,
                      volumetricDivisor:
                        effectiveStandardTable.volumetricDivisor,
                    },
                    rules: effectiveStandardTable.rules,
                  }
                : null,
              optionalFreeShippingTable: optionalFreeShippingTable
                ? {
                    meta: {
                      capHalfPriceBelow:
                        optionalFreeShippingTable.capHalfPriceBelow,
                      minCost: optionalFreeShippingTable.minCost,
                      freeShippingMandatoryFrom:
                        optionalFreeShippingTable.freeShippingMandatoryFrom,
                      volumetricMode: optionalFreeShippingTable.volumetricMode,
                      volumetricDivisor:
                        optionalFreeShippingTable.volumetricDivisor,
                    },
                    rules: optionalFreeShippingTable.rules,
                  }
                : null,
              offerOptionalFreeShipping: rowOfferOptional,
              freeShippingOverrides: {
                mandatoryThreshold:
                  systemParameters.freeShippingMandatoryThreshold,
                minCost: systemParameters.freeShippingMinCost,
              },
              input: {
                price: candidatePrice,
                weightKg: product.weight,
                widthCm: product.width,
                lengthCm: product.length,
                heightCm: product.height,
                useVolumetricWeight: systemParameters.useVolumetricWeight,
                volumetricDivisor: systemParameters.volumetricDivisor,
              },
            });
            return lookup.matched && lookup.finalCost !== null
              ? lookup.finalCost
              : null;
          }
        : undefined,
    });
  }

  function handleToggleOptionalFreeShippingAll(enable: boolean) {
    if (!activePlatform) return;
    setOptionalFreeShippingByKey((prev) => {
      const next = { ...prev };
      for (const product of filteredProducts) {
        next[priceKey(activePlatform.id, product.id)] = enable;
      }
      return next;
    });
  }

  function handleApplyTargetMarginAll() {
    if (!activePlatform) return;
    setErrorMessage(null);
    setStatusMessage(null);

    const nextInputs: Record<string, string> = { ...salePriceInputs };
    let applied = 0;

    for (const product of filteredProducts) {
      const suggested = computeSuggestedPrice(product);
      if (suggested !== null) {
        nextInputs[priceKey(activePlatform.id, product.id)] =
          suggested.toFixed(2);
        applied += 1;
      }
    }

    if (applied === 0) {
      setErrorMessage(
        pricingMode === "margin"
          ? "A soma de Comissão (%) + Margem Alvo (%) deve ser menor que 100% para calcular o preço."
          : pricingMode === "markup_factor"
            ? "Informe um custo maior que zero e um multiplicador positivo para calcular os preços."
            : "Comissão (%) + Acréscimos (%) atingiram 100% ou mais; reduza as taxas para calcular."
      );
      return;
    }

    setSalePriceInputs(nextInputs);
    setStatusMessage(
      `Preço sugerido (${formatPricingTargetLabel(
        pricingMode,
        targetMargin
      )}) aplicado em ${applied} item(ns).`
    );
  }

  function handleApplyTargetMarginSingle(product: ProductDTO) {
    if (!activePlatform) return;
    setErrorMessage(null);
    const suggested = computeSuggestedPrice(product);
    if (suggested === null) {
      setErrorMessage(
        pricingMode === "margin"
          ? "Comissão (%) + Margem Alvo atingem 100% ou mais; reduza a margem alvo."
          : pricingMode === "markup_factor"
            ? "Produto sem custo efetivo ou multiplicador inválido."
            : "Não foi possível sugerir preço para este item com as taxas atuais."
      );
      return;
    }
    setSalePriceInputs((prev) => ({
      ...prev,
      [priceKey(activePlatform.id, product.id)]: suggested.toFixed(2),
    }));
  }

  const selectableTableTypes = useMemo(
    () =>
      initialTableTypes.filter(
        (opt) => opt.active || opt.id === selectedTableTypeId
      ),
    [initialTableTypes, selectedTableTypeId]
  );

  const selectablePricingTypes = useMemo(
    () =>
      initialPricingTypes.filter(
        (opt) => opt.active || opt.id === selectedPricingTypeId
      ),
    [initialPricingTypes, selectedPricingTypeId]
  );

  const filteredSavedTables = useMemo(() => {
    const q = tableSearchTerm.trim().toLowerCase();
    return savedTables.filter((t) => {
      if (
        tablePlatformFilter !== "all" &&
        String(t.platformId) !== tablePlatformFilter
      ) {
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
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.description ?? "").toLowerCase().includes(q) ||
        t.platform.name.toLowerCase().includes(q) ||
        (t.tableTypeName ?? "").toLowerCase().includes(q) ||
        (t.pricingTypeName ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    savedTables,
    tableSearchTerm,
    tablePlatformFilter,
    tableTypeFilter,
    pricingTypeFilter,
  ]);

  function openSaveModal() {
    if (!activePlatform) return;
    setSaveFormError(null);
    if (activePricingTable) {
      setSaveMode("update");
      setTableNameInput(activePricingTable.name);
      setTableDescriptionInput(activePricingTable.description ?? "");
      setSelectedTableTypeId(activePricingTable.tableTypeId);
      setSelectedPricingTypeId(activePricingTable.pricingTypeId);
    } else {
      const today = formatDatePtBr(new Date());
      setSaveMode("create");
      setTableNameInput(`${activePlatform.name} — ${today}`);
      setTableDescriptionInput("");
    }
    setSaveModalOpen(true);
  }

  async function handleConfirmSaveTable(event: FormEvent) {
    event.preventDefault();
    if (!activePlatform) return;

    const trimmedName = tableNameInput.trim();
    if (trimmedName.length < 2) {
      setSaveFormError(
        "Informe um nome com pelo menos 2 caracteres para a tabela."
      );
      return;
    }

    if (systemParameters.blockNegativeMargin) {
      const calcByProductId = new Map(
        calculatedRows.map((row) => [row.product.id, row])
      );
      const violatingSkus: string[] = [];

      for (const product of products) {
        if (!includedProductIdSet.has(product.id)) continue;
        const key = priceKey(activePlatform.id, product.id);
        const salePrice = Math.max(0, parseDecimal(salePriceInputs[key] ?? ""));
        if (salePrice <= 0) continue;

        const existingRow = calcByProductId.get(product.id);
        let netProfit = existingRow?.netProfit ?? 0;
        let profitMarginPercent = existingRow?.profitMarginPercent ?? 0;

        if (!existingRow) {
          const rawCustomFreight = customFreightInputs[key];
          const hasCustomFreight =
            rawCustomFreight !== undefined && rawCustomFreight.trim() !== "";
          const rowOfferOptional =
            activeShippingTable?.shippingType === "frete_gratis_opcional"
              ? true
              : Boolean(optionalFreeShippingByKey[key]);
          let freightValue = defaultFreight;

          if (hasCustomFreight) {
            freightValue = Math.max(0, parseDecimal(rawCustomFreight));
          } else if (activeShippingTable) {
            const lookup = resolvePlatformShippingCost({
              standardTable: effectiveStandardTable
                ? {
                    meta: {
                      capHalfPriceBelow:
                        effectiveStandardTable.capHalfPriceBelow,
                      minCost: effectiveStandardTable.minCost,
                      freeShippingMandatoryFrom:
                        effectiveStandardTable.freeShippingMandatoryFrom,
                      volumetricMode: effectiveStandardTable.volumetricMode,
                      volumetricDivisor:
                        effectiveStandardTable.volumetricDivisor,
                    },
                    rules: effectiveStandardTable.rules,
                  }
                : null,
              optionalFreeShippingTable: optionalFreeShippingTable
                ? {
                    meta: {
                      capHalfPriceBelow:
                        optionalFreeShippingTable.capHalfPriceBelow,
                      minCost: optionalFreeShippingTable.minCost,
                      freeShippingMandatoryFrom:
                        optionalFreeShippingTable.freeShippingMandatoryFrom,
                      volumetricMode:
                        optionalFreeShippingTable.volumetricMode,
                      volumetricDivisor:
                        optionalFreeShippingTable.volumetricDivisor,
                    },
                    rules: optionalFreeShippingTable.rules,
                  }
                : null,
              offerOptionalFreeShipping: rowOfferOptional,
              freeShippingOverrides: {
                mandatoryThreshold:
                  systemParameters.freeShippingMandatoryThreshold,
                minCost: systemParameters.freeShippingMinCost,
              },
              input: {
                price: salePrice,
                weightKg: product.weight,
                widthCm: product.width,
                lengthCm: product.length,
                heightCm: product.height,
                useVolumetricWeight: systemParameters.useVolumetricWeight,
                volumetricDivisor: systemParameters.volumetricDivisor,
              },
            });
            if (lookup.matched && lookup.finalCost !== null) {
              freightValue = lookup.finalCost;
            }
          }

          const rawAdd = otherAdditionsByKey[key] ?? "";
          const effectiveAdd = enableOtherAdditions
            ? rawAdd.trim() !== ""
              ? Math.max(0, parseDecimal(rawAdd))
              : defaultOtherAdditions
            : 0;
          const rawDisc = otherDiscountsByKey[key] ?? "";
          const effectiveDisc = enableOtherDiscounts
            ? rawDisc.trim() !== ""
              ? Math.max(0, parseDecimal(rawDisc))
              : defaultOtherDiscounts
            : 0;

          const fallbackCalc = calculatePricingRow({
            costPrice: product.effectiveCostPrice,
            salePrice,
            commissionRate,
            fixedFee,
            feeTable: activeFeeTableInput,
            freight: freightValue,
            taxRateOnCost,
            taxBaseMode: systemParameters.taxBaseMode,
            otherAdditions: effectiveAdd,
            otherAdditionsType,
            otherDiscounts: effectiveDisc,
            otherDiscountsType,
          });
          netProfit = fallbackCalc.netProfit;
          profitMarginPercent = fallbackCalc.profitMarginPercent;
        }

        const violatesMinMargin =
          product.minMarginPercent !== null &&
          profitMarginPercent < product.minMarginPercent;

        if (netProfit < 0 || violatesMinMargin) {
          violatingSkus.push(
            `${product.sku} (${profitMarginPercent.toFixed(1)}%)`
          );
        }
      }

      if (violatingSkus.length > 0) {
        const preview = violatingSkus.slice(0, 4).join(", ");
        const suffix =
          violatingSkus.length > 4
            ? ` e +${violatingSkus.length - 4} item(ns)`
            : "";
        setSaveFormError(
          `Bloqueado pelo parâmetro "Travar margem negativa/mínima": ajuste os SKUs ${preview}${suffix} antes de salvar.`
        );
        return;
      }
    }

    setSaving(true);
    setSaveFormError(null);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const items = products
        .filter((product) => includedProductIdSet.has(product.id))
        .map((product) => {
        const key = priceKey(activePlatform.id, product.id);
        const salePrice = Math.max(0, parseDecimal(salePriceInputs[key] ?? ""));
        const rawFreight = customFreightInputs[key];
        const customFreight =
          rawFreight !== undefined && rawFreight.trim() !== ""
            ? Math.max(0, parseDecimal(rawFreight))
            : null;
        const rawAdd = otherAdditionsByKey[key];
        const otherAdditions =
          rawAdd !== undefined && rawAdd.trim() !== ""
            ? Math.max(0, parseDecimal(rawAdd))
            : null;
        const rawDisc = otherDiscountsByKey[key];
        const otherDiscounts =
          rawDisc !== undefined && rawDisc.trim() !== ""
            ? Math.max(0, parseDecimal(rawDisc))
            : null;
        return {
          productId: product.id,
          salePrice,
          customFreight,
          offerOptionalFreeShipping: Boolean(optionalFreeShippingByKey[key]),
          otherAdditions,
          otherDiscounts,
        };
      });

      const isUpdate = saveMode === "update" && activePricingTable !== null;
      const endpoint = isUpdate
        ? `/api/pricing-tables/${activePricingTable.id}`
        : "/api/pricing-tables";

      const response = await fetch(endpoint, {
        method: isUpdate ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          description: tableDescriptionInput.trim() || null,
          platformId: activePlatform.id,
          shippingTableId: selectedShippingTableId,
          feeTableId: selectedFeeTableId,
          tableTypeId: selectedTableTypeId,
          pricingTypeId: selectedPricingTypeId,
          commissionRate,
          fixedFee,
          taxRateOnCost,
          defaultFreight,
          pricingMode,
          targetMargin,
          enableOtherAdditions,
          otherAdditionsType,
          defaultOtherAdditions,
          enableOtherDiscounts,
          otherDiscountsType,
          defaultOtherDiscounts,
          syncPlatformPrices,
          items,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setSaveFormError(
          data.error ?? "Não foi possível salvar a tabela de precificação."
        );
        return;
      }

      const savedTable: PricingTableDTO = data.table;
      setSavedTables((prev) => [
        savedTable,
        ...prev.filter((t) => t.id !== savedTable.id),
      ]);
      setActivePricingTable(savedTable);
      setSaveModalOpen(false);
      const savedMsg = `Tabela "${savedTable.name}" ${isUpdate ? "atualizada" : "salva"} com sucesso (${savedTable.itemCount} produto(s)).`;
      setStatusMessage(savedMsg);
      toast.success(savedMsg);
    } catch {
      const msg = "Erro de comunicação ao salvar a tabela.";
      setSaveFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  function applyTableToCalculatorState(table: PricingTableDTO) {
    const prefix = `${table.platformId}:`;

    setSalePriceInputs((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      for (const item of table.items) {
        if (item.salePrice > 0) {
          next[priceKey(table.platformId, item.productId)] = String(
            item.salePrice
          );
        }
      }
      return next;
    });

    setCustomFreightInputs((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      for (const item of table.items) {
        if (item.customFreight !== null) {
          next[priceKey(table.platformId, item.productId)] = String(
            item.customFreight
          );
        }
      }
      return next;
    });

    setOptionalFreeShippingByKey((prev) => {
      const next: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      for (const item of table.items) {
        if (item.offerOptionalFreeShipping) {
          next[priceKey(table.platformId, item.productId)] = true;
        }
      }
      return next;
    });

    setOtherAdditionsByKey((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      for (const item of table.items) {
        if (item.otherAdditions !== null) {
          next[priceKey(table.platformId, item.productId)] = String(
            item.otherAdditions
          );
        }
      }
      return next;
    });

    setOtherDiscountsByKey((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      for (const item of table.items) {
        if (item.otherDiscounts !== null) {
          next[priceKey(table.platformId, item.productId)] = String(
            item.otherDiscounts
          );
        }
      }
      return next;
    });

    const hasShippingTable =
      table.shippingTableId !== null &&
      allShippingTablesWithOwner.some(
        (entry) => entry.table.id === table.shippingTableId
      );
    const targetPlatform = platforms.find((p) => p.id === table.platformId);
    const hasFeeTable =
      table.feeTableId != null &&
      (targetPlatform?.feeTables?.some((ft) => ft.id === table.feeTableId) ??
        false);

    setSelectedPlatformId(table.platformId);
    setSelectedShippingTableId(hasShippingTable ? table.shippingTableId : null);
    setSelectedFeeTableId(hasFeeTable ? (table.feeTableId ?? null) : null);
    setSelectedTableTypeId(table.tableTypeId);
    setSelectedPricingTypeId(table.pricingTypeId);
    setCommissionRateInput(String(table.commissionRate));
    setFixedFeeInput(String(table.fixedFee));
    setTaxRateOnCostInput(String(table.taxRateOnCost));
    setDefaultFreightInput(String(table.defaultFreight));
    setPricingMode(table.pricingMode);
    setTargetMarginInput(String(table.targetMargin));
    setEnableOtherAdditions(table.enableOtherAdditions);
    setOtherAdditionsType(table.otherAdditionsType);
    setDefaultOtherAdditionsInput(String(table.defaultOtherAdditions));
    setEnableOtherDiscounts(table.enableOtherDiscounts);
    setOtherDiscountsType(table.otherDiscountsType);
    setDefaultOtherDiscountsInput(String(table.defaultOtherDiscounts));
    const validIds = new Set(products.map((p) => p.id));
    setIncludedProductIds(
      table.items.map((item) => item.productId).filter((id) => validIds.has(id))
    );
    setActivePricingTable(table);
    setSavedTables((prev) => prev.map((t) => (t.id === table.id ? table : t)));
  }

  async function handleLoadSavedTable(tableSummary: PricingTableDTO) {
    setLoadingTableId(tableSummary.id);
    setLoadTableError(null);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch(`/api/pricing-tables/${tableSummary.id}`);
      const data = await response.json();
      if (!response.ok) {
        setLoadTableError(
          data.error ?? "Não foi possível carregar a tabela selecionada."
        );
        return;
      }

      const table: PricingTableDTO = data.table;
      const targetPlatform = platforms.find((p) => p.id === table.platformId);
      if (!targetPlatform) {
        setLoadTableError(
          `A plataforma "${table.platform.name}" vinculada a esta tabela não está mais disponível.`
        );
        return;
      }

      applyTableToCalculatorState(table);
      setLoadModalOpen(false);
      const msg = `Tabela "${table.name}" carregada (${table.items.length} produto(s) recuperado(s)).`;
      setStatusMessage(msg);
      toast.info(msg);
    } catch {
      setLoadTableError("Erro de comunicação ao carregar a tabela salva.");
    } finally {
      setLoadingTableId(null);
    }
  }

  async function handleRecalculateActiveTable() {
    if (!activePricingTable) return;
    setRecalculatingActiveTable(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch(
        `/api/pricing-tables/${activePricingTable.id}/recalculate`,
        { method: "POST" }
      );
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(
          data.error ?? "Não foi possível recalcular a tabela ativa."
        );
        return;
      }

      const updatedTable: PricingTableDTO = data.table;
      applyTableToCalculatorState(updatedTable);
      setStatusMessage(
        `Tabela "${updatedTable.name}" recalculada em 1 clique (${
          data.updatedPriceCount
        } preço(s) ajustado(s) para ${formatPricingTargetLabel(
          updatedTable.pricingMode,
          updatedTable.targetMargin
        )}).`
      );
    } catch {
      setErrorMessage("Erro de comunicação ao recalcular a tabela ativa.");
    } finally {
      setRecalculatingActiveTable(false);
    }
  }

  async function handleConfirmDeleteTable() {
    if (!deleteTableTarget) return;
    setDeletingTable(true);
    setDeleteTableError(null);

    try {
      const response = await fetch(
        `/api/pricing-tables/${deleteTableTarget.id}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        setDeleteTableError(
          data.error ?? "Não foi possível excluir a tabela salva."
        );
        return;
      }

      setSavedTables((prev) =>
        prev.filter((t) => t.id !== deleteTableTarget.id)
      );
      if (activePricingTable?.id === deleteTableTarget.id) {
        setActivePricingTable(null);
      }
      setDeleteTableTarget(null);
    } catch {
      setDeleteTableError("Erro de comunicação ao excluir a tabela.");
    } finally {
      setDeletingTable(false);
    }
  }

  async function handleExport(
    format: "analytical" | "marketplace_xlsx" | "marketplace_csv"
  ) {
    if (!activePlatform) return;
    setExporting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/pricing/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platformName: activePlatform.name,
          format,
          includeOtherAdditions: enableOtherAdditions,
          includeOtherDiscounts: enableOtherDiscounts,
          rows: calculatedRows.map((row) => ({
            sku: row.product.sku,
            ean: row.product.ean,
            name: row.product.name,
            costPrice: row.costPrice,
            salePrice: row.salePrice,
            feeValue: row.feeValue,
            freightValue: row.freightValue,
            otherAdditionsValue: row.otherAdditionsValue,
            otherDiscountsValue: row.otherDiscountsValue,
            grossProfit: row.grossProfit,
            netProfit: row.netProfit,
            profitMarginPercent: row.profitMarginPercent,
            markupPercent: row.markupPercent,
            markupFactor: row.markupFactor,
          })),
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        setErrorMessage(err.error ?? "Não foi possível exportar a planilha.");
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download =
        format === "marketplace_csv"
          ? `precos-marketplace-${activePlatform.slug}.csv`
          : format === "marketplace_xlsx"
            ? `precos-marketplace-${activePlatform.slug}.xlsx`
            : `precificacao-${activePlatform.slug}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMessage("Erro de comunicação ao gerar o arquivo.");
    } finally {
      setExporting(false);
    }
  }

  if (platforms.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <Calculator className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">
          Nenhuma plataforma cadastrada
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Cadastre ao menos uma plataforma antes de usar a calculadora.
        </p>
        <Link
          href="/plataformas"
          className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Ir para Plataformas
        </Link>
      </div>
    );
  }

  const baselineSaleMap: Record<string, string> = {};
  const baselineFreightMap: Record<string, string> = {};
  const baselineOptMap: Record<string, boolean> = {};
  for (const saved of initialSavedPrices) {
    if (
      activePricingTable &&
      saved.platformId === activePricingTable.platformId
    ) {
      continue;
    }
    const k = priceKey(saved.platformId, saved.productId);
    baselineSaleMap[k] = String(saved.salePrice);
    if (saved.customFreight !== null) {
      baselineFreightMap[k] = String(saved.customFreight);
    }
    if (saved.offerOptionalFreeShipping) {
      baselineOptMap[k] = true;
    }
  }
  if (activePricingTable) {
    for (const item of activePricingTable.items) {
      const k = priceKey(activePricingTable.platformId, item.productId);
      if (item.salePrice > 0) baselineSaleMap[k] = String(item.salePrice);
      if (item.customFreight !== null) {
        baselineFreightMap[k] = String(item.customFreight);
      }
      if (item.offerOptionalFreeShipping) baselineOptMap[k] = true;
    }
  }

  let dirtyChangesCount = 0;
  for (const product of products) {
    if (!includedProductIdSet.has(product.id)) continue;
    const k = priceKey(activePlatform.id, product.id);
    const curSale = parseDecimal(salePriceInputs[k] ?? "");
    const baseSale = parseDecimal(baselineSaleMap[k] ?? "");
    const curFreight = (customFreightInputs[k] ?? "").trim();
    const baseFreight = (baselineFreightMap[k] ?? "").trim();
    const curOpt = Boolean(optionalFreeShippingByKey[k]);
    const baseOpt = Boolean(baselineOptMap[k]);
    if (
      Math.abs(curSale - baseSale) >= 0.005 ||
      curFreight !== baseFreight ||
      curOpt !== baseOpt
    ) {
      dirtyChangesCount += 1;
    }
  }

  function handleDiscardChanges() {
    if (!activePlatform) return;
    const prefix = `${activePlatform.id}:`;
    setSalePriceInputs((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      for (const [k, v] of Object.entries(baselineSaleMap)) {
        if (k.startsWith(prefix)) next[k] = v;
      }
      return next;
    });
    setCustomFreightInputs((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      for (const [k, v] of Object.entries(baselineFreightMap)) {
        if (k.startsWith(prefix)) next[k] = v;
      }
      return next;
    });
    setOptionalFreeShippingByKey((prev) => {
      const next: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      for (const [k, v] of Object.entries(baselineOptMap)) {
        if (k.startsWith(prefix)) next[k] = v;
      }
      return next;
    });
    toast.info("Alterações pendentes descartadas.");
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Calculadora de Precificação
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Simule e salve o Valor de VENDA por plataforma com cálculo automático
            de taxas, frete por cubagem/faixa de preço, lucro bruto e lucro
            líquido.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <IconHintButton
            onClick={() => {
              setLoadTableError(null);
              setLoadModalOpen(true);
            }}
            hint={`Tabelas salvas (${savedTables.length})`}
            icon={
              <FolderOpen
                className="h-4 w-4 text-indigo-600"
                aria-hidden="true"
              />
            }
            badge={savedTables.length}
            variant="secondary"
            hintPosition="bottom"
          />

          {canExport ? (
            <div className="flex flex-wrap items-center gap-2">
              <IconHintButton
                onClick={() => handleExport("analytical")}
                disabled={calculatedRows.length === 0}
                loading={exporting}
                hint="Exportar Excel analítico (.xlsx)"
                icon={
                  <Download
                    className="h-4 w-4 text-slate-600"
                    aria-hidden="true"
                  />
                }
                variant="secondary"
                hintPosition="bottom"
              />
              <IconHintButton
                onClick={() => handleExport("marketplace_xlsx")}
                disabled={calculatedRows.length === 0}
                loading={exporting}
                hint="Exportar para marketplaces (.xlsx)"
                icon={<FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
                variant="emerald"
                hintPosition="bottom"
              />
              <IconHintButton
                onClick={() => handleExport("marketplace_csv")}
                disabled={calculatedRows.length === 0}
                loading={exporting}
                hint="Exportar para marketplaces (.csv)"
                icon={<FileText className="h-4 w-4" aria-hidden="true" />}
                variant="emerald"
                hintPosition="bottom"
              />
            </div>
          ) : null}

          {canSave ? (
            <SaveButton
              type="button"
              onClick={openSaveModal}
              loading={saving}
              label="Salvar tabela de precificação"
              hintPosition="bottom"
              hintAlign="right"
            />
          ) : null}
        </div>
      </div>

      {activePricingTable ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-sm text-indigo-950">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Tabela carregada
              </span>
              <span className="font-semibold">{activePricingTable.name}</span>
              <span className="text-xs text-indigo-700">
                • {activePricingTable.platform.name}
              </span>
              {activePricingTable.tableTypeName ? (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-indigo-800 ring-1 ring-indigo-200">
                  Tabela: {activePricingTable.tableTypeName}
                </span>
              ) : null}
              {activePricingTable.pricingTypeName ? (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-indigo-800 ring-1 ring-indigo-200">
                  Precificação: {activePricingTable.pricingTypeName}
                </span>
              ) : null}
            </div>
            <IconHintButton
              onClick={() => setActivePricingTable(null)}
              hint="Desvincular tabela carregada"
              icon={<X className="h-4 w-4" aria-hidden="true" />}
              variant="ghost"
              size="sm"
              hintAlign="right"
              className="text-indigo-700 hover:bg-indigo-100"
            />
          </div>

          {activeTableStaleness?.isStale ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-amber-950">
                    Tabela desatualizada:{" "}
                    {activeTableStaleness.affectedItemCount} item(ns) com custo
                    alterado após o salvamento
                  </p>
                  <p className="text-xs text-amber-900">
                    SKUs afetados:{" "}
                    {activeTableStaleness.affectedSkus.join(", ") || "—"}.
                    Recalcule para atualizar os preços mantendo a meta (
                    {formatPricingTargetLabel(
                      activePricingTable.pricingMode,
                      activePricingTable.targetMargin
                    )}
                    ).
                  </p>
                </div>
              </div>
              {canSave ? (
                <IconHintButton
                  onClick={handleRecalculateActiveTable}
                  loading={recalculatingActiveTable}
                  hint="Recalcular tabela em 1 clique"
                  icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                  variant="amber"
                  hintAlign="right"
                />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Painel de Parâmetros da Plataforma e Simulação */}
      <section
        aria-label="Parâmetros da plataforma"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="grid items-end gap-4 md:grid-cols-4 lg:grid-cols-12">
          <div className="md:col-span-2 lg:col-span-2">
            <div className="mb-1 flex min-h-5 items-center justify-between gap-2">
              <label
                htmlFor="calc-platform"
                className="block text-xs font-medium text-slate-600"
              >
                Plataforma
              </label>
            </div>
            <select
              id="calc-platform"
              value={activePlatform?.id ?? 0}
              onChange={(e) => handleChangePlatform(Number(e.target.value))}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
            >
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {!p.active ? "(Inativa)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 lg:col-span-3">
            <div className="mb-1 flex min-h-5 items-center justify-between gap-2">
              <label
                htmlFor="calc-shipping-table"
                className="block text-xs font-medium text-slate-600"
              >
                Tabela de Frete
              </label>
              {isReusedShippingTable && activeShippingTableOwner ? (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                  Compartilhada de {activeShippingTableOwner.name}
                </span>
              ) : null}
            </div>
            <select
              id="calc-shipping-table"
              value={
                selectedShippingTableId !== null
                  ? String(selectedShippingTableId)
                  : ""
              }
              onChange={(e) =>
                setSelectedShippingTableId(
                  e.target.value ? Number(e.target.value) : null
                )
              }
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              <option value="">Sem tabela (usar frete padrão/manual)</option>
              {activePlatform && activePlatform.shippingTables.length > 0 ? (
                <optgroup label={`Desta plataforma (${activePlatform.name})`}>
                  {activePlatform.shippingTables.map((table) => (
                    <option key={table.id} value={String(table.id)}>
                      {table.name}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {allShippingTablesWithOwner.some(
                (entry) => entry.ownerPlatform.id !== activePlatform?.id
              ) ? (
                <optgroup label="Reutilizar de outras plataformas">
                  {allShippingTablesWithOwner
                    .filter(
                      (entry) => entry.ownerPlatform.id !== activePlatform?.id
                    )
                    .map((entry) => (
                      <option key={entry.table.id} value={String(entry.table.id)}>
                        {entry.table.name} ({entry.ownerPlatform.name})
                      </option>
                    ))}
                </optgroup>
              ) : null}
            </select>
          </div>

          <div className="md:col-span-2 lg:col-span-3">
            <div className="mb-1 flex min-h-5 items-center justify-between gap-2">
              <label
                htmlFor="calc-fee-table"
                className="block text-xs font-medium text-slate-600"
              >
                Tabela de Taxas
              </label>
              {activePlatform && canViewFees ? (
                <Link
                  href={`/plataformas/${activePlatform.id}/taxas`}
                  title={`Configurar taxas variáveis de ${activePlatform.name}`}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 transition hover:text-indigo-700"
                >
                  <Percent className="h-3 w-3" aria-hidden="true" />
                  <span>Configurar</span>
                </Link>
              ) : null}
            </div>
            <select
              id="calc-fee-table"
              value={selectedFeeTableId !== null ? String(selectedFeeTableId) : ""}
              onChange={(e) =>
                setSelectedFeeTableId(
                  e.target.value ? Number(e.target.value) : null
                )
              }
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              <option value="">Taxa simples (comissão / fixa manual)</option>
              {activePlatformFeeTables.map((table) => (
                <option key={table.id} value={String(table.id)}>
                  {table.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 lg:col-span-2">
            <div className="mb-1 flex min-h-5 items-center justify-between gap-1">
              <label
                htmlFor="calc-commission"
                className="block text-xs font-medium text-slate-600"
              >
                Comissão (%)
              </label>
              {activeFeeTable ? (
                <span className="text-[10px] font-medium text-indigo-600">
                  Por faixa
                </span>
              ) : null}
            </div>
            <input
              id="calc-commission"
              type="text"
              inputMode="decimal"
              disabled={Boolean(activeFeeTable)}
              value={commissionRateInput}
              onChange={(e) => setCommissionRateInput(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            />
          </div>

          <div className="md:col-span-1 lg:col-span-2">
            <div className="mb-1 flex min-h-5 items-center justify-between gap-1">
              <label
                htmlFor="calc-fixed-fee"
                className="text-xs font-medium text-slate-600"
              >
                Taxa Fixa (R$)
              </label>
              {!activeFeeTable && fixedFee > 0 ? (
                <button
                  type="button"
                  onClick={() => setFixedFeeInput("0")}
                  className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  Zerar
                </button>
              ) : activeFeeTable ? (
                <span className="text-[10px] font-medium text-indigo-600">
                  Por faixa
                </span>
              ) : null}
            </div>
            <input
              id="calc-fixed-fee"
              type="text"
              inputMode="decimal"
              disabled={Boolean(activeFeeTable)}
              value={fixedFeeInput}
              onChange={(e) => setFixedFeeInput(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-4 lg:grid-cols-6">
          <div>
            <label
              htmlFor="calc-tax-cost"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              {systemParameters.taxBaseMode === "sale"
                ? "Imposto s/ Venda (%)"
                : "Imposto s/ Custo (%)"}
            </label>
            <input
              id="calc-tax-cost"
              type="text"
              inputMode="decimal"
              value={taxRateOnCostInput}
              onChange={(e) => setTaxRateOnCostInput(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="calc-default-freight"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Frete Padrão (R$)
            </label>
            <input
              id="calc-default-freight"
              type="text"
              inputMode="decimal"
              value={defaultFreightInput}
              onChange={(e) => setDefaultFreightInput(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-4 flex flex-wrap items-end gap-3">
            <div className="w-48">
              <label
                htmlFor="calc-pricing-mode"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Modo de Precificação
              </label>
              <select
                id="calc-pricing-mode"
                value={pricingMode}
                onChange={(e) =>
                  handleChangePricingMode(
                    e.target.value as PricingCalculationMode
                  )
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900"
              >
                {PRICING_MODE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="w-40">
              <label
                htmlFor="calc-target-margin"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                {pricingMode === "markup_factor"
                  ? "Multiplicador (x)"
                  : pricingMode === "markup_net"
                    ? "Markup Líq. Alvo (%)"
                    : "Margem Alvo (%)"}
              </label>
              <input
                id="calc-target-margin"
                type="text"
                inputMode="decimal"
                value={targetMarginInput}
                onChange={(e) => setTargetMarginInput(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
              />
            </div>

            <IconHintButton
              onClick={handleApplyTargetMarginAll}
              hint={
                pricingMode === "margin"
                  ? "Aplicar margem alvo em todos os produtos"
                  : "Aplicar markup alvo em todos os produtos"
              }
              icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
              variant="indigo"
            />

            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href="/parametros"
                title="Alterar parâmetros globais de cubagem e arredondamento"
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium transition hover:opacity-80 ${
                  effectiveVolumetricInfo.useVolumetricWeight
                    ? "bg-sky-50 text-sky-700"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {effectiveVolumetricInfo.useVolumetricWeight
                  ? `Peso cubado: Ativo (÷${effectiveVolumetricInfo.volumetricDivisor})`
                  : "Somente peso real (sem cubagem)"}
              </Link>
              {systemParameters.priceRoundingMode !== "none" ? (
                <Link
                  href="/parametros"
                  className="inline-flex items-center rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-medium text-violet-700 transition hover:opacity-80"
                >
                  {PRICE_ROUNDING_OPTIONS.find(
                    (o) => o.value === systemParameters.priceRoundingMode
                  )?.label ?? "Arredondamento"}
                </Link>
              ) : null}
            </div>

            {mandatoryFreeShippingFrom !== null ? (
              <div className="flex flex-wrap items-center gap-2">
                <IconHintButton
                  onClick={() => handleToggleOptionalFreeShippingAll(true)}
                  hint={`Ativar frete grátis opcional (< R$ ${mandatoryFreeShippingFrom}) em todos`}
                  icon={<Truck className="h-4 w-4" aria-hidden="true" />}
                  variant="emerald"
                />
                <IconHintButton
                  onClick={() => handleToggleOptionalFreeShippingAll(false)}
                  hint="Desativar frete grátis opcional em todos"
                  icon={<PackageX className="h-4 w-4" aria-hidden="true" />}
                  variant="secondary"
                />
              </div>
            ) : null}
          </div>
        </div>

        {/* Opções ativáveis: Outros acréscimos, Outros descontos e Simulador Ads & Cupom */}
        <div
          className={`mt-4 grid gap-4 border-t border-slate-100 pt-4 ${
            canSimulateAds ? "md:grid-cols-3" : "sm:grid-cols-2"
          }`}
        >
          <div
            className={`rounded-xl border p-3.5 transition ${
              enableOtherAdditions
                ? "border-amber-200 bg-amber-50/40"
                : "border-slate-200 bg-slate-50/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="toggle-other-additions"
                className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-800"
              >
                <input
                  id="toggle-other-additions"
                  type="checkbox"
                  checked={enableOtherAdditions}
                  onChange={(e) => setEnableOtherAdditions(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                />
                <span>Outros Acréscimos</span>
              </label>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  enableOtherAdditions
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-200/80 text-slate-600"
                }`}
              >
                {enableOtherAdditions ? "Ativado" : "Inativo"}
              </span>
            </div>

            {enableOtherAdditions ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  aria-label="Unidade de Outros Acréscimos"
                  value={otherAdditionsType}
                  onChange={(e) =>
                    setOtherAdditionsType(
                      e.target.value === "percent" ? "percent" : "fixed"
                    )
                  }
                  className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
                >
                  <option value="fixed">Valor fixo (R$)</option>
                  <option value="percent">% sobre Venda</option>
                </select>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Valor padrão de Outros Acréscimos"
                  value={defaultOtherAdditionsInput}
                  onChange={(e) =>
                    setDefaultOtherAdditionsInput(e.target.value)
                  }
                  placeholder="0.00"
                  className="h-10 w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-right text-xs font-medium tabular-nums text-slate-900"
                />
                <span className="text-[11px] text-slate-500">
                  Padrão (ajustável por produto)
                </span>
              </div>
            ) : null}
          </div>

          <div
            className={`rounded-xl border p-3.5 transition ${
              enableOtherDiscounts
                ? "border-rose-200 bg-rose-50/40"
                : "border-slate-200 bg-slate-50/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="toggle-other-discounts"
                className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-800"
              >
                <input
                  id="toggle-other-discounts"
                  type="checkbox"
                  checked={enableOtherDiscounts}
                  onChange={(e) => setEnableOtherDiscounts(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                />
                <span>Outros Descontos</span>
              </label>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  enableOtherDiscounts
                    ? "bg-rose-100 text-rose-800"
                    : "bg-slate-200/80 text-slate-600"
                }`}
              >
                {enableOtherDiscounts ? "Ativado" : "Inativo"}
              </span>
            </div>

            {enableOtherDiscounts ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  aria-label="Unidade de Outros Descontos"
                  value={otherDiscountsType}
                  onChange={(e) =>
                    setOtherDiscountsType(
                      e.target.value === "percent" ? "percent" : "fixed"
                    )
                  }
                  className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800"
                >
                  <option value="fixed">Valor fixo (R$)</option>
                  <option value="percent">% sobre Venda</option>
                </select>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Valor padrão de Outros Descontos"
                  value={defaultOtherDiscountsInput}
                  onChange={(e) =>
                    setDefaultOtherDiscountsInput(e.target.value)
                  }
                  placeholder="0.00"
                  className="h-10 w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-right text-xs font-medium tabular-nums text-slate-900"
                />
                <span className="text-[11px] text-slate-500">
                  Padrão (ajustável por produto)
                </span>
              </div>
            ) : null}
          </div>

          {canSimulateAds ? (
          <div
            className={`rounded-xl border p-3.5 transition ${
              enableAdsCampaign
                ? "border-indigo-200 bg-indigo-50/40"
                : "border-slate-200 bg-slate-50/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="toggle-ads-campaign"
                className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-800"
              >
                <input
                  id="toggle-ads-campaign"
                  type="checkbox"
                  checked={enableAdsCampaign}
                  onChange={(e) => setEnableAdsCampaign(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                />
                <span>Simulador Ads &amp; Cupom</span>
              </label>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  enableAdsCampaign
                    ? "bg-indigo-100 text-indigo-800"
                    : "bg-slate-200/80 text-slate-600"
                }`}
              >
                {enableAdsCampaign ? "Ativado" : "Inativo"}
              </span>
            </div>

            {enableAdsCampaign ? (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="default-ads-rate"
                    className="text-[11px] font-medium text-slate-700"
                  >
                    Ads / ACOS (%)
                  </label>
                  <input
                    id="default-ads-rate"
                    type="text"
                    inputMode="decimal"
                    value={defaultAdsRateInput}
                    onChange={(e) => setDefaultAdsRateInput(e.target.value)}
                    placeholder="0"
                    className="h-9 w-20 rounded-lg border border-slate-300 bg-white px-2 text-right text-xs font-medium tabular-nums text-slate-900"
                  />
                  <select
                    aria-label="Unidade do cupom da loja"
                    value={couponType}
                    onChange={(e) =>
                      setCouponType(
                        e.target.value === "percent" ? "percent" : "fixed"
                      )
                    }
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800"
                  >
                    <option value="fixed">Cupom (R$)</option>
                    <option value="percent">Cupom (%)</option>
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Valor do cupom da loja"
                    value={defaultCouponInput}
                    onChange={(e) => setDefaultCouponInput(e.target.value)}
                    placeholder="0"
                    className="h-9 w-20 rounded-lg border border-slate-300 bg-white px-2 text-right text-xs font-medium tabular-nums text-slate-900"
                  />
                </div>
                <p className="text-[10px] leading-snug text-indigo-800">
                  Exibe automaticamente o <strong>ACOS Máx.</strong> e o{" "}
                  <strong>ROAS Mín.</strong> para não entrar no prejuízo.
                </p>
              </div>
            ) : null}
          </div>
          ) : null}
        </div>

        {mandatoryFreeShippingFrom !== null ? (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-900">
            <strong>Regra de Frete Grátis:</strong> obrigatório para produtos a
            partir de{" "}
            <strong>{formatCurrency(mandatoryFreeShippingFrom)}</strong>, quando
            ativado, valores de frete apresentam uma tarifa mínima de{" "}
            <strong>{formatCurrency(optionalMinCost)}</strong>.
          </p>
        ) : null}
      </section>

      {/* Feedbacks */}
      <div aria-live="polite" className="space-y-2">
        {errorMessage ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
          >
            {errorMessage}
          </p>
        ) : null}
        {statusMessage ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        ) : null}
      </div>

      {/* Resumo Rápido */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-xs font-medium text-slate-500">
            Itens Precificados
          </span>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {summary.pricedCount}
            <span className="ml-1.5 text-sm font-normal text-slate-400">
              / {summary.totalItems}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-xs font-medium text-slate-500">
            Margem Média (% LUCRO)
          </span>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.avgMargin.toFixed(2)}%
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-xs font-medium text-slate-500">
            Saúde dos Preços
          </span>
          <p className="mt-1 text-sm font-semibold text-slate-800">
            <span className="text-emerald-700">{summary.positive} com lucro</span>
            {" • "}
            <span className="text-red-600">{summary.negative} em prejuízo</span>
          </p>
        </div>
      </div>

      {/* Tabela da Calculadora */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <search className="w-full sm:max-w-xs">
                <label htmlFor={searchInputId} className="sr-only">
                  Filtrar produtos por SKU, EAN, nome ou marca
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
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCalcPage(1);
                    }}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Filtrar por SKU, EAN, item ou marca..."
                    className="min-h-10 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </search>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
                {(
                  [
                    { id: "all", label: "Todos" },
                    { id: "simple", label: "Simples" },
                    { id: "kit", label: "Kits" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setTypeFilter(tab.id);
                      setCalcPage(1);
                    }}
                    className={`rounded-lg px-3 py-1.5 font-medium transition ${
                      typeFilter === tab.id
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {facetOptions.brands.length > 0 ? (
                <select
                  aria-label="Filtrar por marca"
                  value={brandFilter}
                  onChange={(e) => {
                    setBrandFilter(e.target.value);
                    setCalcPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  <option value="all">Todas as marcas</option>
                  {facetOptions.brands.map((b) => (
                    <option key={b} value={b}>
                      Marca: {b}
                    </option>
                  ))}
                </select>
              ) : null}

              {facetOptions.categories.length > 0 ? (
                <select
                  aria-label="Filtrar por categoria"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setCalcPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  <option value="all">Todas as categorias</option>
                  {facetOptions.categories.map((c) => (
                    <option key={c} value={c}>
                      Cat.: {c}
                    </option>
                  ))}
                </select>
              ) : null}

              {facetOptions.suppliers.length > 0 ? (
                <select
                  aria-label="Filtrar por fornecedor"
                  value={supplierFilter}
                  onChange={(e) => {
                    setSupplierFilter(e.target.value);
                    setCalcPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  <option value="all">Todos os fornecedores</option>
                  {facetOptions.suppliers.map((s) => (
                    <option key={s} value={s}>
                      Forn.: {s}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {availableProductsToAdd.length > 0 ? (
                <select
                  aria-label="Adicionar produto à tabela"
                  value=""
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    if (id > 0) {
                      handleAddSingleProduct(id);
                    }
                  }}
                  className="min-h-10 max-w-64 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  <option value="">+ Adicionar produto...</option>
                  {availableProductsToAdd.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.sku}
                      {p.ean ? ` • EAN ${p.ean}` : ""} — {p.name}
                    </option>
                  ))}
                </select>
              ) : null}

              <IconHintButton
                onClick={openBulkProductsModal}
                hint={`Escolher produtos em massa (${includedProductIds.length}/${products.length})`}
                icon={<ListChecks className="h-4 w-4" aria-hidden="true" />}
                badge={`${includedProductIds.length}/${products.length}`}
                variant="indigo"
                hintAlign="right"
              />

              <ColumnVisibilityMenu
                columns={CALCULATOR_TABLE_COLUMNS.filter((col) => {
                  if (col.id === "otherAdditions" && !enableOtherAdditions) {
                    return false;
                  }
                  if (col.id === "otherDiscounts" && !enableOtherDiscounts) {
                    return false;
                  }
                  if (col.id === "adsCoupon" && (!canSimulateAds || !enableAdsCampaign)) {
                    return false;
                  }
                  if (col.id === "breakEvenAcos" && !canSimulateAds) {
                    return false;
                  }
                  return true;
                })}
                visibleSet={visibleColumns}
                onToggle={toggleColumn}
                onShowAll={showAllColumns}
                onResetDefaults={resetDefaultColumns}
                hint="Escolher colunas da calculadora"
                align="right"
              />

              <p className="text-xs font-medium text-slate-500">
                {calculatedRows.length} exibido(s)
              </p>
            </div>
          </div>
        </div>

        {calculatedRows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm text-slate-500">
              {includedProductIds.length === 0
                ? "Nenhum produto incluído nesta tabela."
                : "Nenhum produto encontrado para o filtro aplicado."}
            </p>
            {includedProductIds.length === 0 && products.length > 0 ? (
              <button
                type="button"
                onClick={openBulkProductsModal}
                className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
              >
                <ListChecks className="h-4 w-4" aria-hidden="true" />
                <span>Escolher Produtos em Massa</span>
              </button>
            ) : null}
          </div>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-700">
                  {isColVisible("sku") ? (
                    <th className="sticky left-0 z-30 border-r border-slate-200 bg-slate-50 px-4 py-3">
                      SKU
                    </th>
                  ) : null}
                  {isColVisible("item") ? (
                    <th className="min-w-52 px-4 py-3">ITEM</th>
                  ) : null}
                  {isColVisible("brand") ? (
                    <th className="px-4 py-3">MARCA</th>
                  ) : null}
                  {isColVisible("weight") ? (
                    <th className="px-4 py-3 text-right">PESO (kg)</th>
                  ) : null}
                  {isColVisible("cost") ? (
                    <th className="px-4 py-3 text-right">CUSTO</th>
                  ) : null}
                  {isColVisible("salePrice") ? (
                    <th className="min-w-40 px-4 py-3 text-right">Valor VENDA</th>
                  ) : null}
                  {isColVisible("competitorPrice") ? (
                    <th className="px-4 py-3 text-right">CONCORRENTE</th>
                  ) : null}
                  {isColVisible("fee") ? (
                    <th className="px-4 py-3 text-right">TAXA</th>
                  ) : null}
                  {isColVisible("freight") ? (
                    <th className="min-w-32 px-4 py-3 text-right">FRETE</th>
                  ) : null}
                  {enableOtherAdditions && isColVisible("otherAdditions") ? (
                    <th className="min-w-32 px-4 py-3 text-right">
                      OUTROS ACRÉSC.
                    </th>
                  ) : null}
                  {enableOtherDiscounts && isColVisible("otherDiscounts") ? (
                    <th className="min-w-32 px-4 py-3 text-right">
                      OUTROS DESC.
                    </th>
                  ) : null}
                  {canSimulateAds && enableAdsCampaign && isColVisible("adsCoupon") ? (
                    <th className="min-w-32 px-4 py-3 text-right">
                      ADS / CUPOM
                    </th>
                  ) : null}
                  {canSimulateAds && (enableAdsCampaign || isColVisible("breakEvenAcos")) ? (
                    <th className="min-w-32 px-4 py-3 text-right">
                      ACOS MÁX. / ROAS
                    </th>
                  ) : null}
                  {isColVisible("taxOnCost") ? (
                    <th className="px-4 py-3 text-right">
                      {systemParameters.taxBaseMode === "sale"
                        ? "IMPOSTO s/ VENDA"
                        : "IMPOSTO s/ CUSTO"}
                    </th>
                  ) : null}
                  {isColVisible("grossProfit") ? (
                    <th className="px-4 py-3 text-right">
                      L. BRUTO (Pre impostos)
                    </th>
                  ) : null}
                  {isColVisible("netProfit") ? (
                    <th className="px-4 py-3 text-right">LUCRO LÍQ.</th>
                  ) : null}
                  {isColVisible("profitMargin") ? (
                    <th className="px-4 py-3 text-right">% LUCRO</th>
                  ) : null}
                  {isColVisible("markup") ? (
                    <th className="px-4 py-3 text-right">MARKUP</th>
                  ) : null}
                  <th className="w-12 px-3 py-3 text-center">
                    <span className="sr-only">Remover</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedRows.map((row, rowIndex) => {
                  const hasSale = row.salePrice > 0;
                  const competitorPrice = row.product.competitorPrice;
                  const minMarginPercent = row.product.minMarginPercent;
                  const aboveCompetitor =
                    hasSale &&
                    competitorPrice !== null &&
                    competitorPrice > 0 &&
                    row.salePrice > competitorPrice + 0.005;
                  const competitorDiffPct =
                    aboveCompetitor && competitorPrice
                      ? ((row.salePrice - competitorPrice) / competitorPrice) *
                        100
                      : 0;
                  const belowMinMargin =
                    hasSale &&
                    minMarginPercent !== null &&
                    row.profitMarginPercent < minMarginPercent;

                  const marginBadgeClass = !hasSale
                    ? "bg-slate-100 text-slate-500"
                    : row.profitMarginPercent < 0
                      ? "bg-red-50 text-red-700"
                      : belowMinMargin || row.profitMarginPercent < 15
                        ? "bg-amber-50 text-amber-800"
                        : "bg-emerald-50 text-emerald-700";

                  return (
                    <tr key={row.product.id} className="group hover:bg-slate-50/70">
                      {isColVisible("sku") ? (
                        <td className="sticky left-0 z-10 border-r border-slate-100 bg-white px-4 py-3 font-mono text-xs font-semibold text-indigo-700 group-hover:bg-slate-50">
                          <span>{row.product.sku}</span>
                          {row.product.ean ? (
                            <span className="mt-0.5 block text-[10px] font-normal text-slate-500">
                              EAN: {row.product.ean}
                            </span>
                          ) : null}
                        </td>
                      ) : null}

                      {isColVisible("item") ? (
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-slate-900">
                              {row.product.name}
                            </span>
                            {row.product.isKit ? (
                              <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                                <Layers className="h-3 w-3" aria-hidden="true" />
                                Kit
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Peso considerado: {row.consideredWeight.toFixed(3)} kg
                            {row.product.brand ? ` • ${row.product.brand}` : ""}
                          </p>
                          {competitorPrice !== null ||
                          minMarginPercent !== null ? (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {competitorPrice !== null ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSalePriceInputs((prev) => ({
                                      ...prev,
                                      [row.key]: competitorPrice.toFixed(2),
                                    }))
                                  }
                                  title="Clique para igualar ao preço do concorrente"
                                  className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                                    aboveCompetitor
                                      ? "bg-amber-100 text-amber-900 hover:bg-amber-200"
                                      : "bg-sky-50 text-sky-700 hover:bg-sky-100"
                                  }`}
                                >
                                  Concorrente: {formatCurrency(competitorPrice)}
                                  {aboveCompetitor
                                    ? ` (+${competitorDiffPct.toFixed(1)}%)`
                                    : ""}
                                </button>
                              ) : null}
                              {minMarginPercent !== null ? (
                                <span
                                  className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    belowMinMargin
                                      ? "bg-rose-100 text-rose-800"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  Margem mín.: {minMarginPercent.toFixed(1)}%
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                      ) : null}

                      {isColVisible("brand") ? (
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {row.product.brand ?? "—"}
                        </td>
                      ) : null}

                      {isColVisible("weight") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-xs text-slate-700">
                          {row.consideredWeight.toFixed(3)}
                        </td>
                      ) : null}

                      {isColVisible("cost") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className="font-medium text-slate-900">
                            {formatCurrency(row.costPrice)}
                          </span>
                          {row.product.costSource === "negotiation" ? (
                            <span className="mt-0.5 block text-[10px] font-semibold text-emerald-700">
                              Condição Comercial
                            </span>
                          ) : row.product.costSource === "kit_components" ? (
                            <span className="mt-0.5 block text-[10px] font-semibold text-emerald-700">
                              Condição (itens)
                            </span>
                          ) : null}
                        </td>
                      ) : null}

                      {isColVisible("salePrice") ? (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <label
                              htmlFor={`sale-${row.product.id}`}
                              className="sr-only"
                            >
                              Valor de venda para {row.product.sku}
                            </label>
                            <input
                              id={`sale-${row.product.id}`}
                              data-calc-sale-idx={rowIndex}
                              type="text"
                              inputMode="decimal"
                              value={row.rawSale}
                              onChange={(e) =>
                                setSalePriceInputs((prev) => ({
                                  ...prev,
                                  [row.key]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (
                                  (e.key === "Enter" && !e.shiftKey) ||
                                  e.key === "ArrowDown"
                                ) {
                                  const next =
                                    document.querySelector<HTMLInputElement>(
                                      `[data-calc-sale-idx="${rowIndex + 1}"]`
                                    );
                                  if (next) {
                                    e.preventDefault();
                                    next.focus();
                                    next.select();
                                  }
                                } else if (
                                  (e.key === "Enter" && e.shiftKey) ||
                                  e.key === "ArrowUp"
                                ) {
                                  const prevInput =
                                    document.querySelector<HTMLInputElement>(
                                      `[data-calc-sale-idx="${rowIndex - 1}"]`
                                    );
                                  if (prevInput) {
                                    e.preventDefault();
                                    prevInput.focus();
                                    prevInput.select();
                                  }
                                }
                              }}
                              placeholder="0.00"
                              className="h-10 w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-right text-sm font-semibold tabular-nums text-slate-900"
                            />
                            <IconHintButton
                              onClick={() =>
                                handleApplyTargetMarginSingle(row.product)
                              }
                              hint={`Sugerir preço (${formatPricingTargetLabel(
                                pricingMode,
                                targetMargin
                              )})`}
                              icon={
                                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              }
                              variant="indigo"
                              size="sm"
                            />
                          </div>
                        </td>
                      ) : null}

                      {isColVisible("competitorPrice") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-xs">
                          {competitorPrice !== null ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSalePriceInputs((prev) => ({
                                  ...prev,
                                  [row.key]: competitorPrice.toFixed(2),
                                }))
                              }
                              title="Clique para igualar ao preço do concorrente"
                              className={`inline-flex rounded px-2 py-0.5 font-semibold transition ${
                                aboveCompetitor
                                  ? "bg-amber-100 text-amber-900 hover:bg-amber-200"
                                  : "bg-sky-50 text-sky-700 hover:bg-sky-100"
                              }`}
                            >
                              {formatCurrency(competitorPrice)}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      ) : null}

                      {isColVisible("fee") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {hasSale ? (
                            <div className="space-y-0.5">
                              <span className="font-medium text-slate-800">
                                {formatCurrency(row.feeValue)}
                              </span>
                              {row.feeLookup ? (
                                <span
                                  title={row.feeLookup.priceRangeLabel}
                                  className="block text-[10px] text-indigo-600"
                                >
                                  {row.feeLookup.summaryLabel}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                      ) : null}

                      {isColVisible("freight") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                        {activeShippingTable ? (
                          <div className="space-y-1">
                            <span className="font-medium text-slate-800">
                              {hasSale ? formatCurrency(row.freightValue) : "—"}
                            </span>
                            {hasSale && row.freightHint ? (
                              <span className="block text-[10px] text-slate-500">
                                {row.flooredByMinCost
                                  ? `Piso mínimo (${formatCurrency(
                                      optionalMinCost
                                    )})`
                                  : row.cappedByHalfPrice
                                    ? "Teto 50% (< R$ 19)"
                                    : row.freightHint}
                              </span>
                            ) : null}
                            {hasSale &&
                            row.freeShippingStatus === "mandatory" ? (
                              <span className="inline-flex rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                Frete grátis obrigatório
                              </span>
                            ) : hasSale &&
                              (row.freeShippingStatus === "optional_enabled" ||
                                row.freeShippingStatus ===
                                  "optional_disabled") ? (
                              <label className="mt-1 inline-flex cursor-pointer items-center justify-end gap-1.5 text-[11px] font-medium text-slate-600">
                                <input
                                  type="checkbox"
                                  disabled={
                                    activeShippingTable.shippingType ===
                                    "frete_gratis_opcional"
                                  }
                                  checked={row.offerOptionalFreeShipping}
                                  onChange={(e) =>
                                    setOptionalFreeShippingByKey((prev) => ({
                                      ...prev,
                                      [row.key]: e.target.checked,
                                    }))
                                  }
                                  className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600"
                                />
                                <span>
                                  Frete grátis (mín.{" "}
                                  {formatCurrency(optionalMinCost)})
                                </span>
                              </label>
                            ) : null}
                          </div>
                        ) : (
                          <div className="inline-flex justify-end">
                            <label
                              htmlFor={`freight-${row.product.id}`}
                              className="sr-only"
                            >
                              Frete manual para {row.product.sku}
                            </label>
                            <input
                              id={`freight-${row.product.id}`}
                              type="text"
                              inputMode="decimal"
                              value={row.rawCustomFreight}
                              onChange={(e) =>
                                setCustomFreightInputs((prev) => ({
                                  ...prev,
                                  [row.key]: e.target.value,
                                }))
                              }
                              placeholder={defaultFreight.toFixed(2)}
                              className="h-10 w-24 rounded-lg border border-slate-300 bg-white px-2 text-right text-xs tabular-nums text-slate-700"
                            />
                          </div>
                        )}
                        </td>
                      ) : null}

                      {enableOtherAdditions && isColVisible("otherAdditions") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div className="inline-flex flex-col items-end">
                            <label
                              htmlFor={`add-${row.product.id}`}
                              className="sr-only"
                            >
                              Outros acréscimos para {row.product.sku}
                            </label>
                            <div className="inline-flex items-center gap-1">
                              <input
                                id={`add-${row.product.id}`}
                                type="text"
                                inputMode="decimal"
                                value={row.rawOtherAddition}
                                onChange={(e) =>
                                  setOtherAdditionsByKey((prev) => ({
                                    ...prev,
                                    [row.key]: e.target.value,
                                  }))
                                }
                                placeholder={defaultOtherAdditions.toFixed(2)}
                                className="h-9 w-20 rounded-lg border border-slate-300 bg-white px-2 text-right text-xs tabular-nums text-slate-800"
                              />
                              <span className="text-[11px] text-slate-500">
                                {otherAdditionsType === "percent" ? "%" : "R$"}
                              </span>
                            </div>
                            {hasSale && otherAdditionsType === "percent" ? (
                              <span className="mt-0.5 text-[10px] text-slate-500">
                                {formatCurrency(row.otherAdditionsValue)}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      ) : null}

                      {enableOtherDiscounts && isColVisible("otherDiscounts") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div className="inline-flex flex-col items-end">
                            <label
                              htmlFor={`disc-${row.product.id}`}
                              className="sr-only"
                            >
                              Outros descontos para {row.product.sku}
                            </label>
                            <div className="inline-flex items-center gap-1">
                              <input
                                id={`disc-${row.product.id}`}
                                type="text"
                                inputMode="decimal"
                                value={row.rawOtherDiscount}
                                onChange={(e) =>
                                  setOtherDiscountsByKey((prev) => ({
                                    ...prev,
                                    [row.key]: e.target.value,
                                  }))
                                }
                                placeholder={defaultOtherDiscounts.toFixed(2)}
                                className="h-9 w-20 rounded-lg border border-slate-300 bg-white px-2 text-right text-xs tabular-nums text-slate-800"
                              />
                              <span className="text-[11px] text-slate-500">
                                {otherDiscountsType === "percent" ? "%" : "R$"}
                              </span>
                            </div>
                            {hasSale && otherDiscountsType === "percent" ? (
                              <span className="mt-0.5 text-[10px] text-slate-500">
                                {formatCurrency(row.otherDiscountsValue)}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      ) : null}

                      {canSimulateAds && enableAdsCampaign && isColVisible("adsCoupon") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div className="inline-flex flex-col items-end">
                            <label
                              htmlFor={`ads-${row.product.id}`}
                              className="sr-only"
                            >
                              Percentual de Ads para {row.product.sku}
                            </label>
                            <div className="inline-flex items-center gap-1">
                              <input
                                id={`ads-${row.product.id}`}
                                type="text"
                                inputMode="decimal"
                                value={row.rawAdsRate}
                                onChange={(e) =>
                                  setAdsRateByKey((prev) => ({
                                    ...prev,
                                    [row.key]: e.target.value,
                                  }))
                                }
                                placeholder={defaultAdsRate.toFixed(1)}
                                className="h-9 w-16 rounded-lg border border-slate-300 bg-white px-2 text-right text-xs tabular-nums text-slate-800"
                              />
                              <span className="text-[11px] text-slate-500">
                                %
                              </span>
                            </div>
                            {hasSale ? (
                              <span className="mt-0.5 text-[10px] text-slate-500">
                                Ads {formatCurrency(row.adsValue)}
                                {row.couponDiscountValue > 0
                                  ? ` · Cup. ${formatCurrency(row.couponDiscountValue)}`
                                  : ""}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      ) : null}

                      {canSimulateAds && (enableAdsCampaign || isColVisible("breakEvenAcos")) ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          {hasSale ? (
                            <div className="inline-flex flex-col items-end">
                              <span
                                className={`text-xs font-bold ${
                                  row.maxBreakEvenAcosPercent <= 0
                                    ? "text-rose-600"
                                    : enableAdsCampaign &&
                                        row.effectiveAdsRate >
                                          row.maxBreakEvenAcosPercent + 0.01
                                      ? "text-rose-600"
                                      : "text-indigo-700"
                                }`}
                              >
                                {row.maxBreakEvenAcosPercent.toFixed(1)}%
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {row.minBreakEvenRoas !== null
                                  ? `ROAS ≥ ${row.minBreakEvenRoas.toFixed(2)}x`
                                  : "Sem folga"}
                              </span>
                              {enableAdsCampaign &&
                              row.effectiveAdsRate >
                                row.maxBreakEvenAcosPercent + 0.01 ? (
                                <span className="mt-0.5 text-[10px] font-semibold text-rose-600">
                                  Ads acima do equilíbrio
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      ) : null}

                      {isColVisible("taxOnCost") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {hasSale ? formatCurrency(row.taxOnCostValue) : "—"}
                        </td>
                      ) : null}

                      {isColVisible("grossProfit") ? (
                        <td
                          className={`px-4 py-3 text-right font-medium tabular-nums ${
                            !hasSale
                              ? "text-slate-400"
                              : row.grossProfit < 0
                                ? "text-red-600"
                                : "text-slate-900"
                          }`}
                        >
                          {hasSale ? formatCurrency(row.grossProfit) : "—"}
                        </td>
                      ) : null}

                      {isColVisible("netProfit") ? (
                        <td
                          className={`px-4 py-3 text-right font-semibold tabular-nums ${
                            !hasSale
                              ? "text-slate-400"
                              : row.netProfit < 0
                                ? "text-red-600"
                                : "text-emerald-700"
                          }`}
                        >
                          {hasSale ? formatCurrency(row.netProfit) : "—"}
                        </td>
                      ) : null}

                      {isColVisible("profitMargin") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${marginBadgeClass}`}
                          >
                            {hasSale
                              ? `${row.profitMarginPercent.toFixed(2)}%`
                              : "—"}
                          </span>
                          {belowMinMargin && minMarginPercent !== null ? (
                            <span className="mt-1 block text-[10px] font-semibold text-rose-600">
                              Abaixo de {minMarginPercent.toFixed(1)}%
                            </span>
                          ) : null}
                        </td>
                      ) : null}

                      {isColVisible("markup") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          {hasSale ? (
                            <div>
                              <span className="text-xs font-semibold text-slate-800">
                                {row.markupPercent.toFixed(1)}%
                              </span>
                              <span className="block text-[10px] text-slate-500">
                                {row.markupFactor.toFixed(2)}x
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      ) : null}

                      <td className="px-3 py-3 text-center">
                        <IconHintButton
                          onClick={() =>
                            handleRemoveProductFromTable(row.product.id)
                          }
                          hint={`Remover ${row.product.sku} desta tabela`}
                          icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          variant="danger"
                          size="sm"
                          hintAlign="right"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {calculatedRows.length > 0 ? (
          <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span>Itens por página:</span>
              <select
                aria-label="Itens por página na calculadora"
                value={String(calcPageSize)}
                onChange={(e) => {
                  setCalcPageSize(Number(e.target.value));
                  setCalcPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
              >
                <option value="15">15</option>
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
                <option value="0">Todos ({calculatedRows.length})</option>
              </select>
            </div>

            {calcPageSize > 0 ? (
              <div className="flex items-center gap-2">
                <span>
                  Página {safeCalcPage} de {calcTotalPages}
                </span>
                <button
                  type="button"
                  disabled={safeCalcPage <= 1}
                  onClick={() => setCalcPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={safeCalcPage >= calcTotalPages}
                  onClick={() =>
                    setCalcPage((p) => Math.min(calcTotalPages, p + 1))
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

        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
          <strong>Fórmulas aplicadas:</strong>{" "}
          <code>
            L. BRUTO (Pre impostos) = Valor VENDA - CUSTO - TAXA - FRETE
            {enableOtherAdditions ? " - OUTROS ACRÉSC." : ""}
            {enableOtherDiscounts ? " - OUTROS DESC." : ""}
            {canSimulateAds && enableAdsCampaign ? " - ADS - CUPOM" : ""}
          </code>
          {" • "}
          <code>
            LUCRO LÍQ. = L. BRUTO - (
            {systemParameters.taxBaseMode === "sale" ? "VENDA" : "CUSTO"} ×{" "}
            {taxRateOnCost}%)
          </code>
          {" • "}
          <code>% LUCRO = (LUCRO LÍQ. ÷ Valor VENDA) × 100</code>
          {" • "}
          <span className="text-slate-500">
            Dica: use{" "}
            <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px]">
              Enter
            </kbd>{" "}
            ou{" "}
            <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px]">
              ↓
            </kbd>{" "}
            no campo de venda para ir à linha abaixo.
          </span>
        </div>
      </div>

      {/* Barra flutuante de alterações pendentes */}
      {canSave && dirtyChangesCount > 0 ? (
        <div className="sticky bottom-3 z-30 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-slate-900 px-4 py-3 text-white shadow-xl print:hidden">
          <div className="flex items-center gap-2 text-xs font-medium">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-slate-950">
              {dirtyChangesCount}
            </span>
            <span>
              alteração(ões) pendente(s) na calculadora ({activePlatform?.name})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDiscardChanges}
              className="rounded-xl border border-white/20 px-3 py-1.5 text-xs font-semibold text-white/90 transition hover:bg-white/10"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={openSaveModal}
              className="rounded-xl bg-indigo-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
            >
              Salvar agora
            </button>
          </div>
        </div>
      ) : null}

      {/* Modal Salvar Tabela de Precificação */}
      <ModalDialog
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Salvar Tabela de Precificação"
        titleId={saveModalTitleId}
        description="Dê um nome para salvar os parâmetros e os preços atuais e poder recuperá-los depois."
        closedBy="closerequest"
      >
        <form onSubmit={handleConfirmSaveTable} className="space-y-4" noValidate>
          {activePricingTable ? (
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5">
              <button
                type="button"
                onClick={() => {
                  setSaveMode("update");
                  setTableNameInput(activePricingTable.name);
                  setTableDescriptionInput(
                    activePricingTable.description ?? ""
                  );
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  saveMode === "update"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Atualizar tabela atual
              </button>
              <button
                type="button"
                onClick={() => {
                  setSaveMode("create");
                  setTableNameInput(`${activePricingTable.name} (Cópia)`);
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  saveMode === "create"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Salvar como nova tabela
              </button>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="save-table-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Nome da tabela{" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              id="save-table-name"
              type="text"
              value={tableNameInput}
              onChange={(e) => setTableNameInput(e.target.value)}
              placeholder="Ex.: Campanha Natal Mercado Livre"
              maxLength={120}
              required
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-700">
                Classificação da Tabela
              </span>
              <Link
                href="/precificacao/tipos"
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Gerenciar nomes
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="save-table-type"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Tipo de Tabela
                </label>
                <select
                  id="save-table-type"
                  value={
                    selectedTableTypeId !== null
                      ? String(selectedTableTypeId)
                      : ""
                  }
                  onChange={(e) =>
                    setSelectedTableTypeId(
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  <option value="">Não definido</option>
                  {selectableTableTypes.map((opt) => (
                    <option key={opt.id} value={String(opt.id)}>
                      {opt.name} {!opt.active ? "(Inativo)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="save-pricing-type"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Tipo de Precificação
                </label>
                <select
                  id="save-pricing-type"
                  value={
                    selectedPricingTypeId !== null
                      ? String(selectedPricingTypeId)
                      : ""
                  }
                  onChange={(e) =>
                    setSelectedPricingTypeId(
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  <option value="">Não definido</option>
                  {selectablePricingTypes.map((opt) => (
                    <option key={opt.id} value={String(opt.id)}>
                      {opt.name} {!opt.active ? "(Inativo)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="save-table-desc"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Observações (opcional)
            </label>
            <textarea
              id="save-table-desc"
              rows={2}
              value={tableDescriptionInput}
              onChange={(e) => setTableDescriptionInput(e.target.value)}
              placeholder="Ex.: Simulação com margem de 20% e imposto de 10%"
              maxLength={500}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <input
              id="save-table-sync"
              type="checkbox"
              checked={syncPlatformPrices}
              onChange={(e) => setSyncPlatformPrices(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
            />
            <label
              htmlFor="save-table-sync"
              className="text-xs font-medium text-slate-700"
            >
              Também atualizar os preços padrão de {activePlatform?.name}
            </label>
          </div>

          <div aria-live="polite">
            {saveFormError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {saveFormError}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setSaveModalOpen(false)}
              disabled={saving}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <SaveButton
              loading={saving}
              label={
                saveMode === "update" && activePricingTable
                  ? "Atualizar tabela de precificação"
                  : "Salvar tabela de precificação"
              }
            />
          </div>
        </form>
      </ModalDialog>

      {/* Modal Tabelas de Precificação Salvas */}
      <ModalDialog
        open={loadModalOpen}
        onClose={() => setLoadModalOpen(false)}
        title="Tabelas de Precificação Salvas"
        titleId={loadModalTitleId}
        description="Selecione uma tabela salva para restaurar os parâmetros e preços na calculadora."
        closedBy="closerequest"
        maxWidthClass="max-w-[78rem]"
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={tableSearchTerm}
                onChange={(e) => setTableSearchTerm(e.target.value)}
                placeholder="Buscar por nome..."
                aria-label="Buscar tabelas salvas"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900"
              />
            </div>
            <select
              value={tablePlatformFilter}
              onChange={(e) => setTablePlatformFilter(e.target.value)}
              aria-label="Filtrar tabelas por plataforma"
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
              {initialTableTypes.map((opt) => (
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
              {initialPricingTypes.map((opt) => (
                <option key={opt.id} value={String(opt.id)}>
                  {opt.name}
                </option>
              ))}
            </select>
          </div>

          {loadTableError ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {loadTableError}
            </p>
          ) : null}

          {filteredSavedTables.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center">
              <FolderOpen
                className="mx-auto h-8 w-8 text-slate-400"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-medium text-slate-800">
                Nenhuma tabela salva encontrada
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {savedTables.length === 0
                  ? "Clique no botão de salvar na calculadora para gravar sua primeira tabela."
                  : "Ajuste os filtros de busca para localizar a tabela desejada."}
              </p>
            </div>
          ) : (
            <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {filteredSavedTables.map((table) => {
                const isCurrent = activePricingTable?.id === table.id;
                const isLoadingRow = loadingTableId === table.id;

                return (
                  <div
                    key={table.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                      isCurrent
                        ? "border-indigo-300 bg-indigo-50/50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-sm font-semibold text-slate-900">
                          {table.name}
                        </span>
                        {isCurrent ? (
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                            Carregada
                          </span>
                        ) : null}
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: table.platform.color }}
                            aria-hidden="true"
                          />
                          {table.platform.name}
                        </span>
                        {table.shippingTableName ? (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {table.shippingTableName}
                          </span>
                        ) : null}
                        {table.tableTypeName ? (
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                            {table.tableTypeName}
                          </span>
                        ) : null}
                        {table.pricingTypeName ? (
                          <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                            {table.pricingTypeName}
                          </span>
                        ) : null}
                        {table.enableOtherAdditions ? (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            Acréscimos:{" "}
                            {table.otherAdditionsType === "percent"
                              ? `${table.defaultOtherAdditions}%`
                              : formatCurrency(table.defaultOtherAdditions)}
                          </span>
                        ) : null}
                        {table.enableOtherDiscounts ? (
                          <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                            Descontos:{" "}
                            {table.otherDiscountsType === "percent"
                              ? `${table.defaultOtherDiscounts}%`
                              : formatCurrency(table.defaultOtherDiscounts)}
                          </span>
                        ) : null}
                      </div>

                      {table.description ? (
                        <p className="text-xs text-slate-600">
                          {table.description}
                        </p>
                      ) : null}

                      <p className="text-[11px] text-slate-500">
                        Comissão {table.commissionRate}% • Taxa{" "}
                        {formatCurrency(table.fixedFee)} • Imposto{" "}
                        {table.taxRateOnCost}% •{" "}
                        <strong>{table.itemCount}</strong> produto(s) •{" "}
                        {formatDateTimePtBr(table.updatedAt)}
                        {table.createdByName
                          ? ` • por ${table.createdByName}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadSavedTable(table)}
                        disabled={loadingTableId !== null}
                        className="inline-flex min-h-10 items-center justify-center rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {isLoadingRow ? "Carregando..." : "Carregar"}
                      </button>

                      {canSave ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTableError(null);
                            setDeleteTableTarget(table);
                          }}
                          disabled={loadingTableId !== null}
                          aria-label={`Excluir tabela ${table.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-red-600 transition hover:border-red-200 hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-end border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setLoadModalOpen(false)}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Fechar
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Modal Escolher Produtos em Massa */}
      <ModalDialog
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Escolher Produtos em Massa"
        titleId={bulkModalTitleId}
        description="Marque os produtos ou cole uma lista de SKUs ou EANs para definir quais itens farão parte desta tabela."
        closedBy="closerequest"
        maxWidthClass="max-w-[70rem]"
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={bulkSearchTerm}
                onChange={(e) => setBulkSearchTerm(e.target.value)}
                placeholder="Filtrar por SKU, EAN, nome ou ID..."
                aria-label="Filtrar produtos na seleção em massa"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900"
              />
            </div>

            <select
              value={bulkTypeFilter}
              onChange={(e) =>
                setBulkTypeFilter(
                  e.target.value as "all" | "simple" | "kit"
                )
              }
              aria-label="Filtrar por tipo de produto"
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
            >
              <option value="all">Todos os tipos (Simples e Kits)</option>
              <option value="simple">Somente Simples</option>
              <option value="kit">Somente Kits</option>
            </select>

            <select
              value={bulkSelectionFilter}
              onChange={(e) =>
                setBulkSelectionFilter(
                  e.target.value as "all" | "selected" | "unselected"
                )
              }
              aria-label="Filtrar por status de seleção"
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
            >
              <option value="all">Todos ({products.length})</option>
              <option value="selected">
                Selecionados ({bulkSelectedIds.length})
              </option>
              <option value="unselected">
                Não selecionados ({products.length - bulkSelectedIds.length})
              </option>
            </select>
          </div>

          {facetOptions.brands.length > 0 ||
          facetOptions.categories.length > 0 ||
          facetOptions.suppliers.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={bulkBrandFilter}
                onChange={(e) => setBulkBrandFilter(e.target.value)}
                aria-label="Filtrar seleção em massa por marca"
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
              >
                <option value="all">Todas as marcas</option>
                {facetOptions.brands.map((b) => (
                  <option key={b} value={b}>
                    Marca: {b}
                  </option>
                ))}
              </select>

              <select
                value={bulkCategoryFilter}
                onChange={(e) => setBulkCategoryFilter(e.target.value)}
                aria-label="Filtrar seleção em massa por categoria"
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
              >
                <option value="all">Todas as categorias</option>
                {facetOptions.categories.map((c) => (
                  <option key={c} value={c}>
                    Categoria: {c}
                  </option>
                ))}
              </select>

              <select
                value={bulkSupplierFilter}
                onChange={(e) => setBulkSupplierFilter(e.target.value)}
                aria-label="Filtrar seleção em massa por fornecedor"
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
              >
                <option value="all">Todos os fornecedores</option>
                {facetOptions.suppliers.map((s) => (
                  <option key={s} value={s}>
                    Fornecedor: {s}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkSelectFiltered(true)}
              disabled={bulkFilteredProducts.length === 0}
              className="inline-flex min-h-9 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
            >
              Selecionar filtrados ({bulkFilteredProducts.length})
            </button>
            <button
              type="button"
              onClick={() => handleBulkSelectFiltered(false)}
              disabled={bulkFilteredProducts.length === 0}
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Desmarcar filtrados
            </button>
            <button
              type="button"
              onClick={() => handleBulkSelectAll(true)}
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Selecionar todos
            </button>
            <button
              type="button"
              onClick={() => handleBulkSelectAll(false)}
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
            >
              Limpar seleção
            </button>
          </div>

          {/* Colar lista de SKUs */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label
                  htmlFor="bulk-sku-list"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Colar lista de SKUs ou EANs (separados por linha, vírgula ou
                  ponto-e-vírgula)
                </label>
                <textarea
                  id="bulk-sku-list"
                  rows={2}
                  value={bulkSkuText}
                  onChange={(e) => setBulkSkuText(e.target.value)}
                  placeholder="Ex.: SKU-001, 7891000000018"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleApplyBulkSkuList("add")}
                  className="inline-flex min-h-10 items-center rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                >
                  Adicionar códigos
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyBulkSkuList("replace")}
                  className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  Substituir pelos códigos
                </button>
              </div>
            </div>
            {bulkSkuFeedback ? (
              <p className="mt-2 text-xs font-medium text-slate-700">
                {bulkSkuFeedback}
              </p>
            ) : null}
          </div>

          {/* Lista de produtos */}
          <div className="max-h-80 overflow-auto rounded-xl border border-slate-200">
            {bulkFilteredProducts.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">
                Nenhum produto encontrado para o filtro aplicado.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-center">Sel.</th>
                    <th className="px-3 py-2.5">SKU</th>
                    <th className="px-3 py-2.5">EAN</th>
                    <th className="px-3 py-2.5">Produto</th>
                    <th className="px-3 py-2.5">Tipo</th>
                    <th className="px-3 py-2.5 text-right">Custo Efetivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {bulkFilteredProducts.map((product) => {
                    const checked = bulkSelectedSet.has(product.id);
                    return (
                      <tr
                        key={product.id}
                        onClick={() => toggleBulkProduct(product.id)}
                        className={`cursor-pointer transition ${
                          checked
                            ? "bg-indigo-50/60 hover:bg-indigo-50"
                            : "hover:bg-slate-50"
                        }`}
                      >
                        <td
                          className="px-3 py-2.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBulkProduct(product.id)}
                            aria-label={`Selecionar ${product.sku}`}
                            className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                          />
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-indigo-700">
                          {product.sku}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">
                          {product.ean ?? "—"}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {product.name}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                              product.isKit
                                ? "bg-violet-50 text-violet-700"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {product.isKit ? "Kit" : "Simples"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium tabular-nums text-slate-900">
                          {formatCurrency(product.effectiveCostPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <p className="text-xs font-medium text-slate-600">
              <strong>{bulkSelectedIds.length}</strong> de{" "}
              <strong>{products.length}</strong> produto(s) selecionado(s)
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkProducts}
                className="min-h-10 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                Aplicar Seleção
              </button>
            </div>
          </div>
        </div>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTableTarget)}
        onClose={() => setDeleteTableTarget(null)}
        onConfirm={handleConfirmDeleteTable}
        title="Excluir tabela salva"
        message={
          deleteTableTarget
            ? `Tem certeza que deseja excluir a tabela "${deleteTableTarget.name}"? Os preços já gravados na plataforma não serão removidos.`
            : ""
        }
        loading={deletingTable}
        error={deleteTableError}
      />
    </div>
  );
}
