"use client";

import {
  BadgePercent,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  History,
  Layers,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  ColumnVisibilityMenu,
  useColumnVisibility,
} from "@/components/ui/ColumnVisibilityMenu";
import {
  IconHintButton,
  IconHintLink,
} from "@/components/ui/IconActionButton";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import { calculateKitTotals, suggestKitSku } from "@/lib/kits";
import type { ProductDTO } from "@/lib/serializers";
import {
  DEFAULT_SYSTEM_PARAMETERS,
  type SystemParametersDTO,
} from "@/lib/system-parameters-shared";
import type { ColumnDefinition } from "@/lib/table-columns";
import { calculateVolumetricWeight } from "@/lib/validators";

type ProductColumnId =
  | "id"
  | "sku"
  | "ean"
  | "name"
  | "brand"
  | "category"
  | "supplier"
  | "weight"
  | "width"
  | "length"
  | "height"
  | "volumetric"
  | "costPrice"
  | "effectiveCostPrice"
  | "competitorPrice"
  | "minMarginPercent";

const PRODUCT_TABLE_COLUMNS: readonly ColumnDefinition<ProductColumnId>[] = [
  { id: "id", label: "ID", defaultVisible: true },
  { id: "sku", label: "SKU", defaultVisible: true },
  { id: "ean", label: "EAN", defaultVisible: true },
  { id: "name", label: "Nome do Produto / Kit", defaultVisible: true },
  { id: "brand", label: "Marca", defaultVisible: false },
  { id: "category", label: "Categoria", defaultVisible: false },
  { id: "supplier", label: "Fornecedor", defaultVisible: false },
  { id: "weight", label: "Peso (kg)", defaultVisible: true },
  { id: "width", label: "Largura (cm)", defaultVisible: true },
  { id: "length", label: "Comprimento (cm)", defaultVisible: true },
  { id: "height", label: "Altura (cm)", defaultVisible: true },
  { id: "volumetric", label: "Peso Cubado (kg)", defaultVisible: true },
  { id: "costPrice", label: "Custo Base", defaultVisible: true },
  { id: "effectiveCostPrice", label: "Custo Aplicado", defaultVisible: true },
  {
    id: "competitorPrice",
    label: "Preço Concorrente",
    defaultVisible: false,
  },
  { id: "minMarginPercent", label: "Margem Mínima (%)", defaultVisible: false },
];

const PRODUCT_COLUMNS_STORAGE_KEY = "precificahub:columns:products:v1";

interface ProductsClientProps {
  initialProducts: ProductDTO[];
  systemParameters?: SystemParametersDTO;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canImport?: boolean;
  canViewHistory?: boolean;
}

interface ProductFormValues {
  sku: string;
  ean: string;
  name: string;
  brand: string;
  category: string;
  supplier: string;
  costPrice: string;
  competitorPrice: string;
  minMarginPercent: string;
  weight: string;
  width: string;
  length: string;
  height: string;
}

type ProductImportStatus =
  | "create"
  | "update"
  | "skipped"
  | "invalid"
  | "duplicate_in_file";

interface ProductImportRowPreview {
  rowNumber: number;
  sku: string;
  ean: string | null;
  name: string;
  costPrice: number;
  weight: number | null;
  width: number | null;
  length: number | null;
  height: number | null;
  status: ProductImportStatus;
  message: string;
}

interface ProductImportResponse {
  dryRun: boolean;
  summary: {
    totalRows: number;
    validCreate: number;
    validUpdate: number;
    skipped: number;
    invalid: number;
    duplicateInFile: number;
    created: number;
    updated: number;
  };
  rows: ProductImportRowPreview[];
}

interface KitComponentDraft {
  componentProductId: number;
  sku: string;
  name: string;
  weight: number;
  width: number | null;
  length: number | null;
  height: number | null;
  costPrice: number;
  quantity: number;
}

type FieldErrors = Partial<Record<keyof ProductFormValues, string>>;

const EMPTY_FORM: ProductFormValues = {
  sku: "",
  ean: "",
  name: "",
  brand: "",
  category: "",
  supplier: "",
  costPrice: "0",
  competitorPrice: "",
  minMarginPercent: "",
  weight: "",
  width: "",
  length: "",
  height: "",
};

function parseDecimalInput(raw: string): number {
  return Number(raw.replace(",", ".").trim());
}

function validateField(
  field: keyof ProductFormValues,
  value: string
): string | undefined {
  const trimmed = value.trim();
  if (field === "sku") {
    if (!trimmed) return "SKU é obrigatório.";
    if (trimmed.length > 64) return "Máximo de 64 caracteres.";
    return undefined;
  }
  if (field === "ean") {
    if (!trimmed) return undefined;
    if (trimmed.length > 32) return "Máximo de 32 caracteres.";
    if (!/^[0-9A-Za-z-]+$/.test(trimmed)) {
      return "EAN deve conter apenas dígitos, letras ou hífen.";
    }
    return undefined;
  }
  if (field === "name") {
    if (trimmed.length < 2) return "Informe ao menos 2 caracteres.";
    if (trimmed.length > 160) return "Máximo de 160 caracteres.";
    return undefined;
  }
  if (field === "brand" || field === "category") {
    if (trimmed.length > 80) return "Máximo de 80 caracteres.";
    return undefined;
  }
  if (field === "supplier") {
    if (trimmed.length > 120) return "Máximo de 120 caracteres.";
    return undefined;
  }
  const num = parseDecimalInput(trimmed);
  if (field === "costPrice") {
    if (!trimmed || !Number.isFinite(num) || num < 0) {
      return "Informe um valor maior ou igual a zero.";
    }
    return undefined;
  }
  if (field === "competitorPrice") {
    if (!trimmed) return undefined;
    if (!Number.isFinite(num) || num <= 0) {
      return "Quando informado, deve ser maior que zero.";
    }
    return undefined;
  }
  if (field === "minMarginPercent") {
    if (!trimmed) return undefined;
    if (!Number.isFinite(num) || num < -100 || num > 100) {
      return "Informe um percentual entre -100 e 100.";
    }
    return undefined;
  }
  if (field === "width" || field === "length" || field === "height") {
    if (!trimmed) return undefined;
    if (!Number.isFinite(num) || num <= 0) {
      return "Quando informado, deve ser maior que zero.";
    }
    return undefined;
  }
  if (!trimmed || !Number.isFinite(num) || num <= 0) {
    return "Informe um valor maior que zero.";
  }
  return undefined;
}

export function ProductsClient({
  initialProducts,
  systemParameters = DEFAULT_SYSTEM_PARAMETERS,
  canCreate,
  canEdit,
  canDelete,
  canImport,
  canViewHistory = false,
}: ProductsClientProps) {
  const toast = useToast();
  const allowImport = canImport ?? canCreate;
  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "simple" | "kit">("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(systemParameters.defaultPageSize);
  const {
    visibleSet: visibleColumns,
    isVisible: isColVisible,
    toggleColumn,
    showAll: showAllColumns,
    resetDefaults: resetDefaultColumns,
  } = useColumnVisibility(PRODUCT_COLUMNS_STORAGE_KEY, PRODUCT_TABLE_COLUMNS);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDTO | null>(null);
  const [form, setForm] = useState<ProductFormValues>(EMPTY_FORM);
  const [isKit, setIsKit] = useState(false);
  const [kitDraftItems, setKitDraftItems] = useState<KitComponentDraft[]>([]);
  const [selectedComponentId, setSelectedComponentId] = useState<string>("");
  const [selectedComponentQty, setSelectedComponentQty] = useState<string>("1");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ProductDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Importação em lote
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<"upsert" | "skip_existing">(
    "upsert"
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importPreview, setImportPreview] =
    useState<ProductImportResponse | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const modalTitleId = useId();
  const importModalTitleId = useId();
  const searchInputId = useId();

  // Produtos simples disponíveis para compor um kit
  const availableSimpleProducts = useMemo(() => {
    const addedIds = new Set(kitDraftItems.map((i) => i.componentProductId));
    return products.filter(
      (p) =>
        !p.isKit &&
        p.id !== editingProduct?.id &&
        !addedIds.has(p.id)
    );
  }, [products, kitDraftItems, editingProduct]);

  const kitTotals = useMemo(
    () => calculateKitTotals(kitDraftItems),
    [kitDraftItems]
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

  const normalizedQuery = searchTerm.trim().toLowerCase();
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (typeFilter === "simple" && p.isKit) return false;
      if (typeFilter === "kit" && !p.isKit) return false;
      if (brandFilter !== "all" && (p.brand ?? "") !== brandFilter) return false;
      if (categoryFilter !== "all" && (p.category ?? "") !== categoryFilter) {
        return false;
      }
      if (supplierFilter !== "all" && (p.supplier ?? "") !== supplierFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        p.sku.toLowerCase().includes(normalizedQuery) ||
        (p.ean ?? "").toLowerCase().includes(normalizedQuery) ||
        p.name.toLowerCase().includes(normalizedQuery) ||
        (p.brand ?? "").toLowerCase().includes(normalizedQuery) ||
        (p.category ?? "").toLowerCase().includes(normalizedQuery) ||
        (p.supplier ?? "").toLowerCase().includes(normalizedQuery) ||
        String(p.id) === normalizedQuery ||
        p.kitItems.some(
          (item) =>
            item.component.sku.toLowerCase().includes(normalizedQuery) ||
            (item.component.ean ?? "").toLowerCase().includes(normalizedQuery)
        )
      );
    });
  }, [
    products,
    typeFilter,
    brandFilter,
    categoryFilter,
    supplierFilter,
    normalizedQuery,
  ]);

  const totalPages = Math.max(
    1,
    pageSize <= 0 ? 1 : Math.ceil(filteredProducts.length / pageSize)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    if (pageSize <= 0) return filteredProducts;
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, safeCurrentPage, pageSize]);

  async function reloadProducts() {
    const response = await fetch("/api/products");
    if (response.ok) {
      const data = await response.json();
      setProducts(data.products);
    }
  }

  function openCreateModal(startAsKit = false) {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setIsKit(startAsKit);
    setKitDraftItems([]);
    const firstSimple = products.find((p) => !p.isKit);
    setSelectedComponentId(firstSimple ? String(firstSimple.id) : "");
    setSelectedComponentQty("1");
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(product: ProductDTO) {
    setEditingProduct(product);
    setForm({
      sku: product.sku,
      ean: product.ean ?? "",
      name: product.name,
      brand: product.brand ?? "",
      category: product.category ?? "",
      supplier: product.supplier ?? "",
      costPrice: String(product.costPrice),
      competitorPrice:
        product.competitorPrice !== null ? String(product.competitorPrice) : "",
      minMarginPercent:
        product.minMarginPercent !== null
          ? String(product.minMarginPercent)
          : "",
      weight: String(product.weight),
      width: product.width !== null ? String(product.width) : "",
      length: product.length !== null ? String(product.length) : "",
      height: product.height !== null ? String(product.height) : "",
    });
    setIsKit(product.isKit);
    const mappedItems: KitComponentDraft[] = product.kitItems.map((item) => ({
      componentProductId: item.componentProductId,
      sku: item.component.sku,
      name: item.component.name,
      weight: item.component.weight,
      width: item.component.width,
      length: item.component.length,
      height: item.component.height,
      costPrice: item.component.effectiveCostPrice,
      quantity: item.quantity,
    }));
    setKitDraftItems(mappedItems);
    const addedIds = new Set(mappedItems.map((i) => i.componentProductId));
    const firstAvailable = products.find(
      (p) => !p.isKit && p.id !== product.id && !addedIds.has(p.id)
    );
    setSelectedComponentId(firstAvailable ? String(firstAvailable.id) : "");
    setSelectedComponentQty("1");
    setFieldErrors({});
    setFormError(null);
    setModalOpen(true);
  }

  function handleFieldChange(field: keyof ProductFormValues, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (formError) setFormError(null);
  }

  function handleFieldBlur(field: keyof ProductFormValues) {
    const message = validateField(field, form[field]);
    if (message) {
      setFieldErrors((prev) => ({ ...prev, [field]: message }));
    }
  }

  function handleAddKitComponent() {
    setFormError(null);
    const compId = Number(selectedComponentId);
    const qty = Math.floor(Number(selectedComponentQty));
    if (!compId || !Number.isFinite(qty) || qty < 1) {
      setFormError("Selecione um produto simples e quantidade válida (>= 1).");
      return;
    }

    const prod = products.find((p) => p.id === compId && !p.isKit);
    if (!prod) return;

    const nextItems: KitComponentDraft[] = [
      ...kitDraftItems,
      {
        componentProductId: prod.id,
        sku: prod.sku,
        name: prod.name,
        weight: prod.weight,
        width: prod.width,
        length: prod.length,
        height: prod.height,
        costPrice: prod.effectiveCostPrice,
        quantity: qty,
      },
    ];
    setKitDraftItems(nextItems);

    // Seleciona automaticamente o próximo produto disponível
    const nextIds = new Set(nextItems.map((i) => i.componentProductId));
    const nextAvail = products.find(
      (p) => !p.isKit && p.id !== editingProduct?.id && !nextIds.has(p.id)
    );
    setSelectedComponentId(nextAvail ? String(nextAvail.id) : "");
    setSelectedComponentQty("1");
  }

  function handleUpdateKitComponentQty(componentId: number, rawQty: string) {
    const qty = Math.max(1, Math.min(9999, Math.floor(Number(rawQty) || 1)));
    setKitDraftItems((prev) =>
      prev.map((item) =>
        item.componentProductId === componentId
          ? { ...item, quantity: qty }
          : item
      )
    );
  }

  function handleRemoveKitComponent(componentId: number) {
    setKitDraftItems((prev) =>
      prev.filter((item) => item.componentProductId !== componentId)
    );
    if (!selectedComponentId) {
      setSelectedComponentId(String(componentId));
    }
  }

  function handleApplySuggestedSku() {
    if (kitDraftItems.length === 0) return;
    const suggested = suggestKitSku(kitDraftItems);
    handleFieldChange("sku", suggested);
  }

  function handleApplySuggestedDimensions() {
    if (kitDraftItems.length === 0) return;
    const totals = calculateKitTotals(kitDraftItems);
    setForm((prev) => ({
      ...prev,
      costPrice: String(totals.costPrice),
      weight: String(totals.weight),
      width: totals.width > 0 ? String(totals.width) : "",
      length: totals.length > 0 ? String(totals.length) : "",
      height: totals.height > 0 ? String(totals.height) : "",
    }));
    setFieldErrors((prev) => ({
      ...prev,
      costPrice: undefined,
      weight: undefined,
      width: undefined,
      length: undefined,
      height: undefined,
    }));
  }

  function openImportModal() {
    setImportFile(null);
    setImportPreview(null);
    setImportError(null);
    setImportSuccess(null);
    setImportModalOpen(true);
  }

  async function runImport(dryRun: boolean) {
    if (!importFile) {
      setImportError("Selecione um arquivo .xlsx ou .csv para continuar.");
      return;
    }

    if (dryRun) {
      setAnalyzing(true);
    } else {
      setImporting(true);
    }
    setImportError(null);
    setImportSuccess(null);

    try {
      const formData = new FormData();
      formData.append("file", importFile);
      formData.append("dryRun", String(dryRun));
      formData.append("mode", importMode);

      const response = await fetch("/api/products/import", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) {
        setImportError(
          data.error ?? "Não foi possível processar a planilha de produtos."
        );
        return;
      }

      const result = data as ProductImportResponse;
      setImportPreview(result);

      if (!dryRun) {
        await reloadProducts();
        const msg = `Importação concluída: ${result.summary.created} criado(s), ${result.summary.updated} atualizado(s).`;
        setImportSuccess(msg);
        toast.success(msg);
      }
    } catch {
      setImportError("Erro de comunicação ao enviar a planilha.");
    } finally {
      setAnalyzing(false);
      setImporting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const nextErrors: FieldErrors = {};
    (Object.keys(form) as Array<keyof ProductFormValues>).forEach((key) => {
      const msg = validateField(key, form[key]);
      if (msg) nextErrors[key] = msg;
    });

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    if (isKit && kitDraftItems.length === 0) {
      setFormError("Adicione pelo menos um produto componente ao kit.");
      return;
    }

    const payload = {
      sku: form.sku.trim(),
      ean: form.ean.trim() || null,
      name: form.name.trim(),
      brand: form.brand.trim() || null,
      category: form.category.trim() || null,
      supplier: form.supplier.trim() || null,
      costPrice: parseDecimalInput(form.costPrice),
      competitorPrice: form.competitorPrice.trim()
        ? parseDecimalInput(form.competitorPrice)
        : null,
      minMarginPercent: form.minMarginPercent.trim()
        ? parseDecimalInput(form.minMarginPercent)
        : null,
      weight: parseDecimalInput(form.weight),
      width: form.width.trim() ? parseDecimalInput(form.width) : null,
      length: form.length.trim() ? parseDecimalInput(form.length) : null,
      height: form.height.trim() ? parseDecimalInput(form.height) : null,
      isKit,
      kitItems: isKit
        ? kitDraftItems.map((item) => ({
            componentProductId: item.componentProductId,
            quantity: item.quantity,
          }))
        : [],
    };

    setSaving(true);
    try {
      const url = editingProduct
        ? `/api/products/${editingProduct.id}`
        : "/api/products";
      const method = editingProduct ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        setFormError(data.error ?? "Não foi possível salvar o produto.");
        return;
      }

      await reloadProducts();
      setModalOpen(false);
      toast.success(
        editingProduct
          ? `Produto ${payload.sku} atualizado com sucesso!`
          : `Produto ${payload.sku} cadastrado com sucesso!`
      );
    } catch {
      setFormError("Erro de comunicação com o servidor.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(`/api/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        setDeleteError(data.error ?? "Não foi possível excluir o produto.");
        return;
      }

      await reloadProducts();
      toast.success(`Produto ${deleteTarget.sku} excluído.`);
      setDeleteTarget(null);
    } catch {
      setDeleteError("Erro de comunicação com o servidor.");
    } finally {
      setDeleting(false);
    }
  }

  const previewCubed = calculateVolumetricWeight(
    parseDecimalInput(form.width) || 0,
    parseDecimalInput(form.length) || 0,
    parseDecimalInput(form.height) || 0,
    systemParameters.volumetricDivisor
  );

  const canConvertToKit =
    !editingProduct || (editingProduct.usedInKitsCount ?? 0) === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Produtos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cadastro com ID, SKU, EAN, Nome, Peso (kg) e dimensões, com suporte
            a importação por planilha e criação de Kits (novo SKU composto).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <IconHintLink
            href="/produtos/negociacoes"
            hint="Condições Comerciais"
            icon={
              <BadgePercent
                className="h-4 w-4 text-emerald-600"
                aria-hidden="true"
              />
            }
            variant="secondary"
            hintPosition="bottom"
          />

          {allowImport ? (
            <IconHintButton
              onClick={openImportModal}
              hint="Importar produtos via planilha (.xlsx / .csv)"
              icon={<FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
              variant="emerald"
              hintPosition="bottom"
            />
          ) : null}

          {canCreate ? (
            <>
              <IconHintButton
                onClick={() => openCreateModal(true)}
                hint="Cadastrar novo Kit"
                icon={<Layers className="h-4 w-4" aria-hidden="true" />}
                variant="indigo"
                hintPosition="bottom"
              />
              <IconHintButton
                onClick={() => openCreateModal(false)}
                hint="Cadastrar novo Produto"
                icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                variant="primary"
                hintPosition="bottom"
                hintAlign="right"
              />
            </>
          ) : null}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <search className="w-full sm:max-w-xs">
                <label htmlFor={searchInputId} className="sr-only">
                  Buscar por ID, SKU, EAN, nome, marca ou categoria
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
                      setCurrentPage(1);
                    }}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Buscar por ID, SKU, EAN, nome ou marca..."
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
                      setCurrentPage(1);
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
                {facetOptions.brands.map((b) => (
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
                {facetOptions.categories.map((c) => (
                  <option key={c} value={c}>
                    Categoria: {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por fornecedor"
                value={supplierFilter}
                onChange={(e) => {
                  setSupplierFilter(e.target.value);
                  setCurrentPage(1);
                }}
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

            <div className="flex items-center gap-2.5 shrink-0">
              <ColumnVisibilityMenu
                columns={PRODUCT_TABLE_COLUMNS}
                visibleSet={visibleColumns}
                onToggle={toggleColumn}
                onShowAll={showAllColumns}
                onResetDefaults={resetDefaultColumns}
                hint="Escolher colunas da tabela de produtos"
              />
              <p className="text-xs font-medium text-slate-500">
                {filteredProducts.length} filtrado(s) de {products.length} item(ns)
              </p>
            </div>
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Package className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhum produto encontrado
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {products.length === 0
                ? "Cadastre o primeiro produto ou kit para iniciar sua base de precificação."
                : "Ajuste o termo de busca ou filtro para localizar o item desejado."}
            </p>
          </div>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  {isColVisible("id") ? <th className="px-4 py-3">ID</th> : null}
                  {isColVisible("sku") ? (
                    <th className="sticky left-0 z-30 border-r border-slate-200 bg-slate-50 px-4 py-3">
                      SKU
                    </th>
                  ) : null}
                  {isColVisible("ean") ? (
                    <th className="px-4 py-3">EAN</th>
                  ) : null}
                  {isColVisible("name") ? (
                    <th className="px-4 py-3">Nome do Produto / Kit</th>
                  ) : null}
                  {isColVisible("brand") ? (
                    <th className="px-4 py-3">Marca</th>
                  ) : null}
                  {isColVisible("category") ? (
                    <th className="px-4 py-3">Categoria</th>
                  ) : null}
                  {isColVisible("supplier") ? (
                    <th className="px-4 py-3">Fornecedor</th>
                  ) : null}
                  {isColVisible("weight") ? (
                    <th className="px-4 py-3 text-right">Peso (kg)</th>
                  ) : null}
                  {isColVisible("width") ? (
                    <th className="px-4 py-3 text-right">Largura (cm)</th>
                  ) : null}
                  {isColVisible("length") ? (
                    <th className="px-4 py-3 text-right">Comprimento (cm)</th>
                  ) : null}
                  {isColVisible("height") ? (
                    <th className="px-4 py-3 text-right">Altura (cm)</th>
                  ) : null}
                  {isColVisible("volumetric") ? (
                    <th className="px-4 py-3 text-right">
                      Peso Cubado (kg)
                      {!systemParameters.useVolumetricWeight ? (
                        <span className="mt-0.5 block text-[10px] font-normal normal-case text-slate-400">
                          Desativado no global
                        </span>
                      ) : null}
                    </th>
                  ) : null}
                  {isColVisible("costPrice") ? (
                    <th className="px-4 py-3 text-right">Custo Base</th>
                  ) : null}
                  {isColVisible("effectiveCostPrice") ? (
                    <th className="px-4 py-3 text-right">Custo Aplicado</th>
                  ) : null}
                  {isColVisible("competitorPrice") ? (
                    <th className="px-4 py-3 text-right">Concorrente</th>
                  ) : null}
                  {isColVisible("minMarginPercent") ? (
                    <th className="px-4 py-3 text-right">Margem Mín.</th>
                  ) : null}
                  {canEdit || canDelete || canViewHistory ? (
                    <th className="px-4 py-3 text-right">Ações</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedProducts.map((product) => {
                  const volumetric = calculateVolumetricWeight(
                    product.width,
                    product.length,
                    product.height,
                    systemParameters.volumetricDivisor
                  );
                  const totalKitUnits = product.kitItems.reduce(
                    (sum, item) => sum + item.quantity,
                    0
                  );
                  return (
                    <tr key={product.id} className="group hover:bg-slate-50/70">
                      {isColVisible("id") ? (
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">
                          #{product.id}
                        </td>
                      ) : null}
                      {isColVisible("sku") ? (
                        <td className="sticky left-0 z-10 border-r border-slate-100 bg-white px-4 py-3 font-mono text-xs font-semibold text-indigo-700 group-hover:bg-slate-50">
                          {product.sku}
                        </td>
                      ) : null}
                      {isColVisible("ean") ? (
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {product.ean ?? "—"}
                        </td>
                      ) : null}
                      {isColVisible("name") ? (
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-slate-900">
                              {product.name}
                            </span>
                            {product.isKit ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                                <Layers className="h-3 w-3" aria-hidden="true" />
                                Kit • {totalKitUnits} un.
                              </span>
                            ) : (product.usedInKitsCount ?? 0) > 0 ? (
                              <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                Em {product.usedInKitsCount} kit(s)
                              </span>
                            ) : null}
                          </div>
                          {product.brand || product.category || product.supplier ? (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {[
                                product.brand ? `Marca: ${product.brand}` : null,
                                product.category
                                  ? `Cat.: ${product.category}`
                                  : null,
                                product.supplier
                                  ? `Forn.: ${product.supplier}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" • ")}
                            </p>
                          ) : null}
                          {product.competitorPrice !== null ||
                          product.minMarginPercent !== null ? (
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {product.competitorPrice !== null ? (
                                <span className="inline-flex rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">
                                  Concorrente: R${" "}
                                  {product.competitorPrice.toFixed(2)}
                                </span>
                              ) : null}
                              {product.minMarginPercent !== null ? (
                                <span className="inline-flex rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                  Margem mín.:{" "}
                                  {product.minMarginPercent.toFixed(1)}%
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                          {product.isKit && product.kitItems.length > 0 ? (
                            <p className="mt-1 text-xs text-slate-500">
                              Composição:{" "}
                              {product.kitItems
                                .map(
                                  (item) =>
                                    `${item.quantity}× ${item.component.sku}`
                                )
                                .join(" + ")}
                            </p>
                          ) : null}
                        </td>
                      ) : null}
                      {isColVisible("brand") ? (
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {product.brand ?? "—"}
                        </td>
                      ) : null}
                      {isColVisible("category") ? (
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {product.category ?? "—"}
                        </td>
                      ) : null}
                      {isColVisible("supplier") ? (
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {product.supplier ?? "—"}
                        </td>
                      ) : null}
                      {isColVisible("weight") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {product.weight.toFixed(3)}
                        </td>
                      ) : null}
                      {isColVisible("width") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {product.width !== null
                            ? product.width.toFixed(2)
                            : "—"}
                        </td>
                      ) : null}
                      {isColVisible("length") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {product.length !== null
                            ? product.length.toFixed(2)
                            : "—"}
                        </td>
                      ) : null}
                      {isColVisible("height") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {product.height !== null
                            ? product.height.toFixed(2)
                            : "—"}
                        </td>
                      ) : null}
                      {isColVisible("volumetric") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                          {volumetric > 0 ? volumetric.toFixed(3) : "—"}
                        </td>
                      ) : null}
                      {isColVisible("costPrice") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span
                            className={
                              product.costSource !== "base"
                                ? "text-xs text-slate-400 line-through"
                                : "text-slate-700"
                            }
                          >
                            R$ {product.costPrice.toFixed(2)}
                          </span>
                        </td>
                      ) : null}
                      {isColVisible("effectiveCostPrice") ? (
                        <td className="px-4 py-3 text-right tabular-nums">
                          {product.costSource === "negotiation" ? (
                            <div className="inline-flex flex-col items-end">
                              <span className="font-semibold text-emerald-700">
                                R$ {product.effectiveCostPrice.toFixed(2)}
                              </span>
                              <Link
                                href="/produtos/negociacoes"
                                className="mt-0.5 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                Condição Comercial
                              </Link>
                            </div>
                          ) : product.costSource === "kit_components" ? (
                            <div className="inline-flex flex-col items-end">
                              <span className="font-semibold text-emerald-700">
                                R$ {product.effectiveCostPrice.toFixed(2)}
                              </span>
                              <Link
                                href="/produtos/negociacoes"
                                className="mt-0.5 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                Condição (itens)
                              </Link>
                            </div>
                          ) : (
                            <span className="font-medium text-slate-900">
                              R$ {product.effectiveCostPrice.toFixed(2)}
                            </span>
                          )}
                        </td>
                      ) : null}
                      {isColVisible("competitorPrice") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-xs text-sky-700">
                          {product.competitorPrice !== null
                            ? `R$ ${product.competitorPrice.toFixed(2)}`
                            : "—"}
                        </td>
                      ) : null}
                      {isColVisible("minMarginPercent") ? (
                        <td className="px-4 py-3 text-right tabular-nums text-xs text-slate-700">
                          {product.minMarginPercent !== null
                            ? `${product.minMarginPercent.toFixed(1)}%`
                            : "—"}
                        </td>
                      ) : null}
                      {canEdit || canDelete || canViewHistory ? (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canViewHistory ? (
                              <IconHintLink
                                href={`/precificacao/historico?productId=${product.id}`}
                                hint={`Histórico de ${product.sku}`}
                                icon={
                                  <History className="h-4 w-4" aria-hidden="true" />
                                }
                                variant="secondary"
                                size="sm"
                                hintAlign="right"
                              />
                            ) : null}
                            {canEdit ? (
                              <IconHintButton
                                onClick={() => openEditModal(product)}
                                hint={`Editar ${product.name}`}
                                icon={
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                }
                                variant="secondary"
                                size="sm"
                                hintAlign="right"
                              />
                            ) : null}
                            {canDelete ? (
                              <IconHintButton
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(product);
                                }}
                                hint={`Excluir ${product.name}`}
                                icon={
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                }
                                variant="danger"
                                size="sm"
                                hintAlign="right"
                              />
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {filteredProducts.length > 0 ? (
          <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span>Itens por página:</span>
              <select
                aria-label="Itens por página"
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
                <option value="0">Todos ({filteredProducts.length})</option>
              </select>
            </div>

            {pageSize > 0 ? (
              <div className="flex items-center gap-2">
                <span>
                  Página {safeCurrentPage} de {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={safeCurrentPage >= totalPages}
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

      {/* Modal Criar/Editar Produto ou Kit */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingProduct
            ? `Editar ${editingProduct.isKit ? "Kit" : "Produto"} #${
                editingProduct.id
              }`
            : isKit
              ? "Criar Novo Kit (Novo SKU)"
              : "Cadastrar Produto"
        }
        titleId={modalTitleId}
        description="Defina se o cadastro é um item simples ou um kit composto por outros produtos (gerando um novo SKU)."
        closedBy="closerequest"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <fieldset className="rounded-xl border border-slate-200 p-3.5">
            <legend className="px-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              Tipo de Cadastro
            </legend>
            <div className="mt-1 flex flex-wrap gap-6">
              <div className="flex items-center gap-2">
                <input
                  id="type-simple"
                  name="productType"
                  type="radio"
                  checked={!isKit}
                  onChange={() => setIsKit(false)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <label
                  htmlFor="type-simple"
                  className="cursor-pointer text-sm font-medium text-slate-800"
                >
                  Produto Simples
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="type-kit"
                  name="productType"
                  type="radio"
                  disabled={!canConvertToKit}
                  checked={isKit}
                  onChange={() => setIsKit(true)}
                  className="h-4 w-4 accent-indigo-600 disabled:opacity-50"
                />
                <label
                  htmlFor="type-kit"
                  className={`text-sm font-medium ${
                    canConvertToKit
                      ? "cursor-pointer text-slate-800"
                      : "text-slate-400"
                  }`}
                >
                  Kit (gera um novo SKU na lista)
                </label>
              </div>
            </div>
            {!canConvertToKit ? (
              <p className="mt-1.5 text-xs text-amber-700">
                Este produto compõe outro kit e não pode ser convertido em kit.
              </p>
            ) : null}
          </fieldset>

          {isKit ? (
            <fieldset className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
              <legend className="px-1.5 text-xs font-semibold uppercase tracking-wide text-violet-800">
                Composição do Kit
              </legend>

              <div className="grid gap-3 sm:grid-cols-[1fr_100px_auto]">
                <div>
                  <label
                    htmlFor="kit-comp-select"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Produto componente
                  </label>
                  <select
                    id="kit-comp-select"
                    value={selectedComponentId}
                    onChange={(e) => setSelectedComponentId(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  >
                    {availableSimpleProducts.length === 0 ? (
                      <option value="">
                        Nenhum produto simples disponível
                      </option>
                    ) : (
                      availableSimpleProducts.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.sku}
                          {p.ean ? ` • EAN ${p.ean}` : ""} — {p.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="kit-comp-qty"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Qtd.
                  </label>
                  <input
                    id="kit-comp-qty"
                    type="number"
                    min={1}
                    max={9999}
                    value={selectedComponentQty}
                    onChange={(e) => setSelectedComponentQty(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleAddKitComponent}
                    disabled={availableSimpleProducts.length === 0}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white transition hover:bg-violet-700 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Adicionar</span>
                  </button>
                </div>
              </div>

              {kitDraftItems.length === 0 ? (
                <p className="rounded-lg border border-dashed border-violet-300 bg-white px-3 py-3 text-center text-xs text-slate-500">
                  Nenhum componente adicionado ainda. Selecione um produto acima e
                  clique em &ldquo;Adicionar&rdquo;.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-violet-200 rounded-xl border border-violet-200 bg-white">
                    {kitDraftItems.map((item) => (
                      <li
                        key={item.componentProductId}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-mono font-semibold text-indigo-700">
                            {item.sku}
                          </span>
                          <span className="ml-2 font-medium text-slate-800">
                            {item.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <label
                            htmlFor={`qty-${item.componentProductId}`}
                            className="text-slate-500"
                          >
                            Qtd:
                          </label>
                          <input
                            id={`qty-${item.componentProductId}`}
                            type="number"
                            min={1}
                            max={9999}
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateKitComponentQty(
                                item.componentProductId,
                                e.target.value
                              )
                            }
                            className="h-9 w-20 rounded-lg border border-slate-300 px-2 text-center text-xs font-semibold text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveKitComponent(item.componentProductId)
                            }
                            aria-label={`Remover ${item.sku} do kit`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 text-xs">
                    <span className="text-slate-600">
                      Soma estimada ({kitTotals.totalUnits} un.):{" "}
                      <strong className="text-emerald-700">
                        R$ {kitTotals.costPrice.toFixed(2)}
                      </strong>{" "}
                      •{" "}
                      <strong className="text-slate-900">
                        {kitTotals.weight.toFixed(3)} kg
                      </strong>{" "}
                      • {kitTotals.width} × {kitTotals.length} ×{" "}
                      {kitTotals.height} cm
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleApplySuggestedSku}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sugerir SKU</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleApplySuggestedDimensions}
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 font-semibold text-violet-700 hover:bg-violet-100"
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Aplicar Custo, Peso e Dimensões</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </fieldset>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prod-sku"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                {isKit ? "Novo SKU do Kit" : "SKU"}{" "}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id="prod-sku"
                name="sku"
                type="text"
                autoFocus={!isKit}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={form.sku}
                onChange={(e) => handleFieldChange("sku", e.target.value)}
                onBlur={() => handleFieldBlur("sku")}
                aria-invalid={Boolean(fieldErrors.sku)}
                aria-describedby={fieldErrors.sku ? "prod-sku-err" : undefined}
                placeholder={isKit ? "Ex: KIT-SKU-001-X2" : "Ex: SKU-003"}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
              {fieldErrors.sku ? (
                <p id="prod-sku-err" className="mt-1 text-xs text-red-600">
                  {fieldErrors.sku}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="prod-ean"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                EAN / Código de Barras (opcional)
              </label>
              <input
                id="prod-ean"
                name="ean"
                type="text"
                inputMode="numeric"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={form.ean}
                onChange={(e) => handleFieldChange("ean", e.target.value)}
                onBlur={() => handleFieldBlur("ean")}
                aria-invalid={Boolean(fieldErrors.ean)}
                aria-describedby={fieldErrors.ean ? "prod-ean-err" : undefined}
                placeholder="Ex: 7891000000018"
                maxLength={32}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
              {fieldErrors.ean ? (
                <p id="prod-ean-err" className="mt-1 text-xs text-red-600">
                  {fieldErrors.ean}
                </p>
              ) : null}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="prod-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                {isKit ? "Nome do Kit" : "Nome do Produto"}{" "}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id="prod-name"
                name="name"
                type="text"
                required
                value={form.name}
                onChange={(e) => handleFieldChange("name", e.target.value)}
                onBlur={() => handleFieldBlur("name")}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={
                  fieldErrors.name ? "prod-name-err" : undefined
                }
                placeholder={
                  isKit
                    ? "Ex: Kit 2 Fones Bluetooth + 1 Suporte"
                    : "Ex: Caixa Organizadora Dobrável"
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
              {fieldErrors.name ? (
                <p id="prod-name-err" className="mt-1 text-xs text-red-600">
                  {fieldErrors.name}
                </p>
              ) : null}
            </div>
          </div>

          <div>
            <label
              htmlFor="prod-cost"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Preço de Custo Base (R$){" "}
              <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <input
              id="prod-cost"
              name="costPrice"
              type="text"
              inputMode="decimal"
              required
              value={form.costPrice}
              onChange={(e) => handleFieldChange("costPrice", e.target.value)}
              onBlur={() => handleFieldBlur("costPrice")}
              aria-invalid={Boolean(fieldErrors.costPrice)}
              aria-describedby={
                fieldErrors.costPrice ? "prod-cost-err" : "prod-cost-hint"
              }
              placeholder="0.00"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
            />
            {fieldErrors.costPrice ? (
              <p id="prod-cost-err" className="mt-1 text-xs text-red-600">
                {fieldErrors.costPrice}
              </p>
            ) : (
              <p id="prod-cost-hint" className="mt-1 text-xs text-slate-500">
                Quando houver condição comercial ativa para este SKU, o preço de
                compra da condição será aplicado automaticamente no lugar do
                custo base.
              </p>
            )}
          </div>

          <fieldset className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              Classificação &amp; Referência de Mercado (Opcional)
            </legend>

            <div className="mt-2 grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="prod-brand"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Marca
                </label>
                <input
                  id="prod-brand"
                  type="text"
                  maxLength={80}
                  value={form.brand}
                  onChange={(e) => handleFieldChange("brand", e.target.value)}
                  onBlur={() => handleFieldBlur("brand")}
                  placeholder="Ex: Logitech"
                  className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
                {fieldErrors.brand ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.brand}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="prod-category"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Categoria
                </label>
                <input
                  id="prod-category"
                  type="text"
                  maxLength={80}
                  value={form.category}
                  onChange={(e) => handleFieldChange("category", e.target.value)}
                  onBlur={() => handleFieldBlur("category")}
                  placeholder="Ex: Periféricos"
                  className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
                {fieldErrors.category ? (
                  <p className="mt-1 text-xs text-red-600">
                    {fieldErrors.category}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="prod-supplier"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Fornecedor
                </label>
                <input
                  id="prod-supplier"
                  type="text"
                  maxLength={120}
                  value={form.supplier}
                  onChange={(e) => handleFieldChange("supplier", e.target.value)}
                  onBlur={() => handleFieldBlur("supplier")}
                  placeholder="Ex: Distribuidora Sul"
                  className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
                {fieldErrors.supplier ? (
                  <p className="mt-1 text-xs text-red-600">
                    {fieldErrors.supplier}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="prod-competitor"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Preço do Concorrente (R$)
                </label>
                <input
                  id="prod-competitor"
                  type="text"
                  inputMode="decimal"
                  value={form.competitorPrice}
                  onChange={(e) =>
                    handleFieldChange("competitorPrice", e.target.value)
                  }
                  onBlur={() => handleFieldBlur("competitorPrice")}
                  placeholder="Ex: 149.90"
                  className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
                {fieldErrors.competitorPrice ? (
                  <p className="mt-1 text-xs text-red-600">
                    {fieldErrors.competitorPrice}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="prod-min-margin"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Margem Líquida Mínima (%)
                </label>
                <input
                  id="prod-min-margin"
                  type="text"
                  inputMode="decimal"
                  value={form.minMarginPercent}
                  onChange={(e) =>
                    handleFieldChange("minMarginPercent", e.target.value)
                  }
                  onBlur={() => handleFieldBlur("minMarginPercent")}
                  placeholder="Ex: 12.5"
                  className="min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                />
                {fieldErrors.minMarginPercent ? (
                  <p className="mt-1 text-xs text-red-600">
                    {fieldErrors.minMarginPercent}
                  </p>
                ) : null}
              </div>
            </div>
          </fieldset>

          <fieldset className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              Peso e Dimensões Finais da Embalagem
            </legend>

            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="prod-weight"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Peso (kg){" "}
                  <span aria-hidden="true" className="text-red-600">*</span>
                </label>
                <input
                  id="prod-weight"
                  name="weight"
                  type="text"
                  inputMode="decimal"
                  required
                  value={form.weight}
                  onChange={(e) => handleFieldChange("weight", e.target.value)}
                  onBlur={() => handleFieldBlur("weight")}
                  aria-invalid={Boolean(fieldErrors.weight)}
                  aria-describedby={
                    fieldErrors.weight ? "prod-weight-err" : undefined
                  }
                  placeholder="0.350"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
                />
                {fieldErrors.weight ? (
                  <p id="prod-weight-err" className="mt-1 text-xs text-red-600">
                    {fieldErrors.weight}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="prod-width"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Largura (cm){" "}
                  <span className="text-xs font-normal text-slate-500">
                    (opcional)
                  </span>
                </label>
                <input
                  id="prod-width"
                  name="width"
                  type="text"
                  inputMode="decimal"
                  value={form.width}
                  onChange={(e) => handleFieldChange("width", e.target.value)}
                  onBlur={() => handleFieldBlur("width")}
                  aria-invalid={Boolean(fieldErrors.width)}
                  aria-describedby={
                    fieldErrors.width ? "prod-width-err" : undefined
                  }
                  placeholder="15.0"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
                />
                {fieldErrors.width ? (
                  <p id="prod-width-err" className="mt-1 text-xs text-red-600">
                    {fieldErrors.width}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="prod-length"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Comprimento (cm){" "}
                  <span className="text-xs font-normal text-slate-500">
                    (opcional)
                  </span>
                </label>
                <input
                  id="prod-length"
                  name="length"
                  type="text"
                  inputMode="decimal"
                  value={form.length}
                  onChange={(e) => handleFieldChange("length", e.target.value)}
                  onBlur={() => handleFieldBlur("length")}
                  aria-invalid={Boolean(fieldErrors.length)}
                  aria-describedby={
                    fieldErrors.length ? "prod-length-err" : undefined
                  }
                  placeholder="20.0"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
                />
                {fieldErrors.length ? (
                  <p id="prod-length-err" className="mt-1 text-xs text-red-600">
                    {fieldErrors.length}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="prod-height"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Altura (cm){" "}
                  <span className="text-xs font-normal text-slate-500">
                    (opcional)
                  </span>
                </label>
                <input
                  id="prod-height"
                  name="height"
                  type="text"
                  inputMode="decimal"
                  value={form.height}
                  onChange={(e) => handleFieldChange("height", e.target.value)}
                  onBlur={() => handleFieldBlur("height")}
                  aria-invalid={Boolean(fieldErrors.height)}
                  aria-describedby={
                    fieldErrors.height ? "prod-height-err" : undefined
                  }
                  placeholder="8.0"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
                />
                {fieldErrors.height ? (
                  <p id="prod-height-err" className="mt-1 text-xs text-red-600">
                    {fieldErrors.height}
                  </p>
                ) : null}
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Peso cubado estimado (fator {systemParameters.volumetricDivisor}):{" "}
              <strong className="font-semibold text-slate-700">
                {previewCubed.toFixed(3)} kg
              </strong>
              {!systemParameters.useVolumetricWeight ? (
                <span className="ml-2 text-amber-700">
                  (Peso cubado desativado nos parâmetros globais)
                </span>
              ) : null}
            </p>
          </fieldset>

          <div aria-live="polite">
            {formError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {formError}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <SaveButton
              loading={saving}
              label={isKit ? "Salvar kit" : "Salvar produto"}
            />
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Importar Produtos via Planilha"
        titleId={importModalTitleId}
        description="Envie um arquivo .xlsx ou .csv seguindo o modelo padrão (SKU, EAN, Nome, Preco de Custo, Peso, Largura, Comprimento, Altura)."
        closedBy="closerequest"
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="imp-prod-file"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Arquivo (.xlsx ou .csv)
              </label>
              <input
                id="imp-prod-file"
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => {
                  const selected = e.target.files?.[0] ?? null;
                  setImportFile(selected);
                  setImportPreview(null);
                  setImportError(null);
                  setImportSuccess(null);
                }}
                className="block w-full rounded-xl border border-slate-300 bg-white p-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
              />
            </div>

            <div>
              <label
                htmlFor="imp-prod-mode"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Comportamento para SKUs já cadastrados
              </label>
              <select
                id="imp-prod-mode"
                value={importMode}
                onChange={(e) => {
                  setImportMode(
                    e.target.value === "skip_existing"
                      ? "skip_existing"
                      : "upsert"
                  );
                  setImportPreview(null);
                }}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="upsert">
                  Atualizar SKUs existentes e criar novos
                </option>
                <option value="skip_existing">
                  Ignorar SKUs já cadastrados (criar apenas novos)
                </option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-xs text-slate-600">
              Baixe o modelo com o layout exato das colunas antes de importar.
            </span>
            <div className="flex items-center gap-3">
              <a
                href="/api/products/template?format=xlsx"
                download="modelo-produtos.xlsx"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Baixar modelo .xlsx</span>
              </a>
              <span className="text-slate-300">|</span>
              <a
                href="/api/products/template?format=csv"
                download="modelo-produtos.csv"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Baixar modelo .csv</span>
              </a>
            </div>
          </div>

          <div aria-live="polite" className="space-y-2">
            {importError ? (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {importError}
              </p>
            ) : null}

            {importSuccess ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{importSuccess}</span>
              </div>
            ) : null}
          </div>

          {importPreview ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <span className="block text-[11px] font-medium text-emerald-700">
                    Novos
                  </span>
                  <span className="text-lg font-bold text-emerald-900">
                    {importPreview.summary.validCreate}
                  </span>
                </div>
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2">
                  <span className="block text-[11px] font-medium text-sky-700">
                    Atualizações
                  </span>
                  <span className="text-lg font-bold text-sky-900">
                    {importPreview.summary.validUpdate}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <span className="block text-[11px] font-medium text-slate-600">
                    Ignorados
                  </span>
                  <span className="text-lg font-bold text-slate-800">
                    {importPreview.summary.skipped}
                  </span>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2">
                  <span className="block text-[11px] font-medium text-red-700">
                    Inválidos / Duplicados
                  </span>
                  <span className="text-lg font-bold text-red-900">
                    {importPreview.summary.invalid +
                      importPreview.summary.duplicateInFile}
                  </span>
                </div>
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
                    <tr className="border-b border-slate-200">
                      <th className="px-3 py-2">Linha</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">EAN</th>
                      <th className="px-3 py-2">Produto</th>
                      <th className="px-3 py-2 text-right">Custo</th>
                      <th className="px-3 py-2 text-right">Peso / Dim.</th>
                      <th className="px-3 py-2">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {importPreview.rows.map((row) => {
                      const badgeClass =
                        row.status === "create"
                          ? "bg-emerald-50 text-emerald-700"
                          : row.status === "update"
                            ? "bg-sky-50 text-sky-700"
                            : row.status === "skipped"
                              ? "bg-slate-100 text-slate-700"
                              : "bg-red-50 text-red-700";

                      return (
                        <tr key={`${row.rowNumber}-${row.sku}`}>
                          <td className="px-3 py-2 font-mono text-slate-500">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold text-indigo-700">
                            {row.sku || "—"}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600">
                            {row.ean ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-slate-800">
                            {row.name || "—"}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                            R$ {row.costPrice.toFixed(2)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {row.weight !== null
                              ? `${row.weight.toFixed(3)}kg${
                                  row.width !== null &&
                                  row.length !== null &&
                                  row.height !== null
                                    ? ` • ${row.width}×${row.length}×${row.height}`
                                    : ""
                                }`
                              : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                            >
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

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              disabled={analyzing || importing}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Fechar
            </button>

            <button
              type="button"
              onClick={() => runImport(true)}
              disabled={!importFile || analyzing || importing}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{analyzing ? "Analisando..." : "Analisar Planilha"}</span>
            </button>

            {importPreview &&
            importPreview.summary.validCreate +
              importPreview.summary.validUpdate >
              0 &&
            !importSuccess ? (
              <button
                type="button"
                onClick={() => runImport(false)}
                disabled={importing || analyzing}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {importing
                    ? "Importando..."
                    : `Confirmar Importação (${
                        importPreview.summary.validCreate +
                        importPreview.summary.validUpdate
                      })`}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={deleteTarget?.isKit ? "Excluir kit" : "Excluir produto"}
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir ${
                deleteTarget.isKit ? "o kit" : "o produto"
              } "${deleteTarget.name}" (SKU ${deleteTarget.sku})? Esta ação não poderá ser desfeita.`
            : ""
        }
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
