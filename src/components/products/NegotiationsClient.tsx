"use client";

import {
  ArrowLeft,
  BadgePercent,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import { formatDatePtBr } from "@/lib/date-format";
import type { SpecialNegotiationDTO } from "@/lib/serializers";

interface ProductOption {
  id: number;
  sku: string;
  ean?: string | null;
  name: string;
  costPrice: number;
}

interface NegotiationsClientProps {
  initialNegotiations: SpecialNegotiationDTO[];
  products: ProductOption[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canImport?: boolean;
}

interface FormValues {
  productId: string;
  purchasePrice: string;
  supplier: string;
  validFrom: string;
  validUntil: string;
  notes: string;
  active: boolean;
  deactivatePrevious: boolean;
}

type ImportStatus =
  | "create"
  | "update"
  | "not_found"
  | "invalid"
  | "duplicate_in_file";

interface ImportPreviewRow {
  rowNumber: number;
  sku: string;
  productId: number | null;
  productName: string | null;
  currentPrice: number | null;
  purchasePrice: number | null;
  supplier: string | null;
  notes: string | null;
  status: ImportStatus;
  message: string;
}

interface ImportResponse {
  dryRun: boolean;
  mode: string;
  summary: {
    total: number;
    validCreate: number;
    validUpdate: number;
    notFound: number;
    invalid: number;
    duplicateInFile: number;
    created: number;
    updated: number;
    skipped: number;
  };
  rows: ImportPreviewRow[];
}

function parseDecimal(raw: string): number {
  return Number(raw.replace(",", ".").trim());
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDateBr(isoDate: string | null): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function NegotiationsClient({
  initialNegotiations,
  products,
  canCreate,
  canEdit,
  canDelete,
  canImport,
}: NegotiationsClientProps) {
  const allowImport = canImport ?? canCreate;
  const [negotiations, setNegotiations] =
    useState<SpecialNegotiationDTO[]>(initialNegotiations);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all"
  );

  // Modal Cadastro/Edição Direta
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SpecialNegotiationDTO | null>(null);
  const [form, setForm] = useState<FormValues>({
    productId: products[0] ? String(products[0].id) : "",
    purchasePrice: "",
    supplier: "",
    validFrom: "",
    validUntil: "",
    notes: "",
    active: true,
    deactivatePrevious: true,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal Importação
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<
    "upsert_active" | "replace_history"
  >("upsert_active");
  const [importPreview, setImportPreview] = useState<ImportResponse | null>(
    null
  );
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [importing, setImporting] = useState(false);

  // Modal Exclusão
  const [deleteTarget, setDeleteTarget] =
    useState<SpecialNegotiationDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const modalTitleId = useId();
  const importModalTitleId = useId();
  const searchInputId = useId();

  const filteredNegotiations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return negotiations.filter((item) => {
      if (statusFilter === "active" && !item.active) return false;
      if (statusFilter === "inactive" && item.active) return false;
      if (!q) return true;
      return (
        item.product.sku.toLowerCase().includes(q) ||
        (item.product.ean ?? "").toLowerCase().includes(q) ||
        item.product.name.toLowerCase().includes(q) ||
        (item.supplier ?? "").toLowerCase().includes(q)
      );
    });
  }, [negotiations, searchTerm, statusFilter]);

  async function refreshList() {
    const response = await fetch("/api/negotiations");
    if (response.ok) {
      const data = await response.json();
      setNegotiations(data.negotiations);
    }
  }

  function openCreateModal() {
    setEditing(null);
    setForm({
      productId: products[0] ? String(products[0].id) : "",
      purchasePrice: "",
      supplier: "",
      validFrom: "",
      validUntil: "",
      notes: "",
      active: true,
      deactivatePrevious: true,
    });
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(item: SpecialNegotiationDTO) {
    setEditing(item);
    setForm({
      productId: String(item.productId),
      purchasePrice: String(item.purchasePrice),
      supplier: item.supplier ?? "",
      validFrom: item.validFrom ?? "",
      validUntil: item.validUntil ?? "",
      notes: item.notes ?? "",
      active: item.active,
      deactivatePrevious: false,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const purchasePrice = parseDecimal(form.purchasePrice);
    if (!Number.isFinite(purchasePrice) || purchasePrice <= 0) {
      setFormError("Informe um preço de compra maior que zero.");
      return;
    }

    if (form.validFrom && form.validUntil && form.validUntil < form.validFrom) {
      setFormError("A data final de vigência deve ser igual ou posterior à inicial.");
      return;
    }

    setSaving(true);
    try {
      const url = editing
        ? `/api/negotiations/${editing.id}`
        : "/api/negotiations";
      const method = editing ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        purchasePrice,
        supplier: form.supplier.trim(),
        notes: form.notes.trim(),
        validFrom: form.validFrom || null,
        validUntil: form.validUntil || null,
        active: form.active,
      };

      if (!editing) {
        payload.productId = Number(form.productId);
        payload.deactivatePrevious = form.deactivatePrevious;
      }

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        setFormError(
          data.error ?? "Não foi possível salvar a condição comercial."
        );
        return;
      }

      await refreshList();
      setModalOpen(false);
    } catch {
      setFormError("Erro de comunicação com o servidor.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: SpecialNegotiationDTO) {
    try {
      const response = await fetch(`/api/negotiations/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !item.active }),
      });
      const data = await response.json();
      if (response.ok) {
        setNegotiations((prev) =>
          prev.map((row) => (row.id === item.id ? data.negotiation : row))
        );
      }
    } catch {
      // mantém estado
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(`/api/negotiations/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        setDeleteError(
          data.error ?? "Não foi possível excluir a condição comercial."
        );
        return;
      }
      setNegotiations((prev) =>
        prev.filter((row) => row.id !== deleteTarget.id)
      );
      setDeleteTarget(null);
    } catch {
      setDeleteError("Erro de comunicação com o servidor.");
    } finally {
      setDeleting(false);
    }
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
      setImportError("Selecione um arquivo .xlsx ou .csv.");
      return;
    }

    setImportError(null);
    setImportSuccess(null);
    if (dryRun) setAnalyzing(true);
    else setImporting(true);

    try {
      const fd = new FormData();
      fd.append("file", importFile);
      fd.append("dryRun", dryRun ? "true" : "false");
      fd.append("mode", importMode);

      const response = await fetch("/api/negotiations/import", {
        method: "POST",
        body: fd,
      });

      const data = await response.json();
      if (!response.ok) {
        setImportError(data.error ?? "Erro ao processar a planilha.");
        return;
      }

      setImportPreview(data as ImportResponse);

      if (!dryRun) {
        await refreshList();
        const { created, updated, skipped } = (data as ImportResponse).summary;
        setImportSuccess(
          `Importação concluída: ${created} criada(s), ${updated} atualizada(s) e ${skipped} ignorada(s).`
        );
      }
    } catch {
      setImportError("Erro de comunicação ao enviar a planilha.");
    } finally {
      setAnalyzing(false);
      setImporting(false);
    }
  }

  const actionableCount = importPreview
    ? importPreview.summary.validCreate + importPreview.summary.validUpdate
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link
            href="/produtos"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voltar para Produtos</span>
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Condições Comerciais
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cadastre preços de compra diferenciados por produto diretamente ou
            importe em lote via planilha (.xlsx / .csv) com SKU e preço de
            compra.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/negotiations/template?format=xlsx"
            download="modelo-condicoes-comerciais.xlsx"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>Modelo .xlsx</span>
          </a>
          <a
            href="/api/negotiations/template?format=csv"
            download="modelo-condicoes-comerciais.csv"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>Modelo .csv</span>
          </a>

          {allowImport ? (
            <button
              type="button"
              onClick={openImportModal}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>Importar Planilha</span>
            </button>
          ) : null}

          {canCreate ? (
            <button
              type="button"
              onClick={openCreateModal}
              disabled={products.length === 0}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nova Condição</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Tabela de Condições Comerciais */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <search className="w-full sm:max-w-sm">
              <label htmlFor={searchInputId} className="sr-only">
                Buscar por SKU, EAN, produto ou fornecedor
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
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Buscar por SKU, EAN, produto ou fornecedor..."
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </search>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
              {(
                [
                  { id: "all", label: "Todas" },
                  { id: "active", label: "Ativas" },
                  { id: "inactive", label: "Inativas" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 font-medium transition ${
                    statusFilter === tab.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs font-medium text-slate-500">
            {filteredNegotiations.length} registro(s)
          </p>
        </div>

        {filteredNegotiations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <BadgePercent className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhuma condição comercial encontrada
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              {negotiations.length === 0
                ? "Cadastre uma condição comercial direta ou importe uma planilha com SKU e preço de compra."
                : "Ajuste a busca ou o filtro para visualizar os registros."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Produto</th>
                  <th className="px-4 py-3 text-right">Custo Base</th>
                  <th className="px-4 py-3 text-right">Preço de Compra</th>
                  <th className="px-4 py-3">Fornecedor</th>
                  <th className="px-4 py-3">Vigência</th>
                  <th className="px-4 py-3">Origem</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Atualizado em</th>
                  {canEdit || canDelete ? (
                    <th className="px-4 py-3 text-right">Ações</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredNegotiations.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">
                      <span>{item.product.sku}</span>
                      {item.product.ean ? (
                        <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                          EAN: {item.product.ean}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {item.product.name}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-500">
                      {item.product.costPrice !== undefined
                        ? formatCurrency(item.product.costPrice)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="font-semibold text-emerald-700">
                        {formatCurrency(item.purchasePrice)}
                      </span>
                      {item.product.costPrice !== undefined &&
                      item.product.costPrice > 0 &&
                      item.purchasePrice < item.product.costPrice ? (
                        <span className="ml-1.5 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          -
                          {Math.round(
                            ((item.product.costPrice - item.purchasePrice) /
                              item.product.costPrice) *
                              100
                          )}
                          %
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.supplier ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.validFrom || item.validUntil ? (
                        <span>
                          {item.validFrom ? formatDateBr(item.validFrom) : "..."}{" "}
                          até{" "}
                          {item.validUntil
                            ? formatDateBr(item.validUntil)
                            : "..."}
                        </span>
                      ) : (
                        "Sem prazo"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                          item.source === "import"
                            ? "bg-sky-50 text-sky-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {item.source === "import" ? "Planilha" : "Manual"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(item)}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                            item.active
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {item.active ? "Ativa" : "Inativa"}
                        </button>
                      ) : (
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            item.active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.active ? "Ativa" : "Inativa"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDatePtBr(item.updatedAt)}
                    </td>
                    {canEdit || canDelete ? (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label={`Editar condição comercial ${item.product.sku}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(item);
                              }}
                              aria-label={`Excluir condição comercial ${item.product.sku}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-red-600 transition hover:border-red-200 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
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

      {/* Modal Cadastro / Edição Direta */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? `Editar Condição Comercial — ${editing.product.sku}`
            : "Nova Condição Comercial"
        }
        titleId={modalTitleId}
        description="Registre um preço de compra diferenciado (condição comercial) para o produto selecionado."
        closedBy="closerequest"
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="neg-product"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Produto (SKU){" "}
              <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <select
              id="neg-product"
              disabled={Boolean(editing)}
              value={form.productId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, productId: e.target.value }))
              }
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-slate-900 disabled:bg-slate-100"
            >
              {products.length === 0 ? (
                <option value="">Nenhum produto disponível</option>
              ) : null}
              {products.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.sku}
                  {p.ean ? ` • EAN ${p.ean}` : ""} — {p.name} (Custo base:{" "}
                  {formatCurrency(p.costPrice)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="neg-price"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Preço de Compra Especial (R$){" "}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id="neg-price"
                type="text"
                inputMode="decimal"
                autoFocus
                required
                value={form.purchasePrice}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, purchasePrice: e.target.value }))
                }
                placeholder="Ex: 24.90"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="neg-supplier"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Fornecedor (opcional)
              </label>
              <input
                id="neg-supplier"
                type="text"
                value={form.supplier}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, supplier: e.target.value }))
                }
                placeholder="Ex: Distribuidora Alfa"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="neg-from"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Válida a partir de
              </label>
              <input
                id="neg-from"
                type="date"
                value={form.validFrom}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, validFrom: e.target.value }))
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="neg-until"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Válida até
              </label>
              <input
                id="neg-until"
                type="date"
                value={form.validUntil}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, validUntil: e.target.value }))
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="neg-notes"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Observações
            </label>
            <textarea
              id="neg-notes"
              rows={2}
              value={form.notes}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, notes: e.target.value }))
              }
              placeholder="Condições de volume, pedido mínimo ou lote..."
              className="w-full rounded-xl border border-slate-300 p-3 text-slate-900"
            />
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2.5">
              <input
                id="neg-active"
                type="checkbox"
                checked={form.active}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, active: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
              />
              <label
                htmlFor="neg-active"
                className="text-sm font-medium text-slate-700"
              >
                Condição comercial ativa
              </label>
            </div>

            {!editing ? (
              <div className="flex items-center gap-2.5">
                <input
                  id="neg-deactivate-prev"
                  type="checkbox"
                  checked={form.deactivatePrevious}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      deactivatePrevious: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                />
                <label
                  htmlFor="neg-deactivate-prev"
                  className="text-sm text-slate-600"
                >
                  Desativar condições comerciais ativas anteriores deste produto
                </label>
              </div>
            ) : null}
          </div>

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
            <SaveButton loading={saving} label="Salvar condição comercial" />
          </div>
        </form>
      </ModalDialog>

      {/* Modal Importação de Planilha */}
      <ModalDialog
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Importar Planilha de Condições Comerciais"
        titleId={importModalTitleId}
        description="Envie um arquivo .xlsx ou .csv com as colunas SKU e Preco de Compra (opcionais: Fornecedor, Observacoes)."
        closedBy="closerequest"
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="imp-file"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Arquivo (.xlsx ou .csv)
              </label>
              <input
                id="imp-file"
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
                htmlFor="imp-mode"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Comportamento para SKUs com condição comercial ativa
              </label>
              <select
                id="imp-mode"
                value={importMode}
                onChange={(e) => {
                  setImportMode(
                    e.target.value === "replace_history"
                      ? "replace_history"
                      : "upsert_active"
                  );
                  setImportPreview(null);
                }}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                <option value="upsert_active">
                  Atualizar condição comercial ativa existente
                </option>
                <option value="replace_history">
                  Desativar anterior e criar nova (histórico)
                </option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-xs text-slate-600">
              Precisa do layout padrão? Baixe o modelo com seus SKUs.
            </span>
            <div className="flex items-center gap-2">
              <a
                href="/api/negotiations/template?format=xlsx"
                download="modelo-condicoes-comerciais.xlsx"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Baixar .xlsx
              </a>
              <span className="text-slate-300">|</span>
              <a
                href="/api/negotiations/template?format=csv"
                download="modelo-condicoes-comerciais.csv"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Baixar .csv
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

          {/* Prévia da Planilha */}
          {importPreview ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <span className="block text-[11px] font-medium text-emerald-700">
                    Novas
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
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                  <span className="block text-[11px] font-medium text-amber-700">
                    SKU não encontrado
                  </span>
                  <span className="text-lg font-bold text-amber-900">
                    {importPreview.summary.notFound}
                  </span>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2">
                  <span className="block text-[11px] font-medium text-red-700">
                    Inválidas / Duplicadas
                  </span>
                  <span className="text-lg font-bold text-red-900">
                    {importPreview.summary.invalid +
                      importPreview.summary.duplicateInFile}
                  </span>
                </div>
              </div>

              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
                    <tr className="border-b border-slate-200">
                      <th className="px-3 py-2">Linha</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Produto</th>
                      <th className="px-3 py-2 text-right">Atual</th>
                      <th className="px-3 py-2 text-right">Novo Preço</th>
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
                            : row.status === "not_found"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-red-50 text-red-700";

                      return (
                        <tr key={`${row.rowNumber}-${row.sku}`}>
                          <td className="px-3 py-2 font-mono text-slate-500">
                            {row.rowNumber}
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                            {row.sku || "—"}
                          </td>
                          <td className="px-3 py-2 text-slate-700">
                            {row.productName ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                            {row.currentPrice !== null
                              ? formatCurrency(row.currentPrice)
                              : "—"}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                            {row.purchasePrice !== null
                              ? formatCurrency(row.purchasePrice)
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

            {importPreview && actionableCount > 0 && !importSuccess ? (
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
                    : `Confirmar Importação (${actionableCount})`}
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
        title="Excluir condição comercial"
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir a condição comercial de ${formatCurrency(
                deleteTarget.purchasePrice
              )} para o produto "${deleteTarget.product.name}" (${
                deleteTarget.product.sku
              })?`
            : ""
        }
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
