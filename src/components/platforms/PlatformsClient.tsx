"use client";

import { ImagePlus, Pencil, Percent, Plus, Search, Store, Trash2, Truck } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { IconHintButton } from "@/components/ui/IconActionButton";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import type { PlatformDTO } from "@/lib/serializers";
import { slugify } from "@/lib/validators";

interface PlatformsClientProps {
  initialPlatforms: PlatformDTO[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canViewShipping?: boolean;
  canViewFees?: boolean;
}

const MAX_LOGO_BYTES = 500 * 1024; // 500 KB

interface PlatformFormValues {
  name: string;
  slug: string;
  color: string;
  logoDataUrl: string | null;
  commissionRate: string;
  fixedFee: string;
  notes: string;
  active: boolean;
}

const EMPTY_FORM: PlatformFormValues = {
  name: "",
  slug: "",
  color: "#4f46e5",
  logoDataUrl: null,
  commissionRate: "0",
  fixedFee: "0",
  notes: "",
  active: true,
};

function parseNum(raw: string): number {
  return Number(raw.replace(",", ".").trim());
}

export function PlatformsClient({
  initialPlatforms,
  canCreate,
  canEdit,
  canDelete,
  canViewShipping = true,
  canViewFees = true,
}: PlatformsClientProps) {
  const [platforms, setPlatforms] = useState<PlatformDTO[]>(initialPlatforms);
  const [searchTerm, setSearchTerm] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlatformDTO | null>(null);
  const [form, setForm] = useState<PlatformFormValues>(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PlatformDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const modalTitleId = useId();
  const searchInputId = useId();

  const q = searchTerm.trim().toLowerCase();
  const filteredPlatforms = q
    ? platforms.filter(
        (p) =>
          p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q)
      )
    : platforms;

  function openCreateModal() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setSlugTouched(false);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(platform: PlatformDTO) {
    setEditing(platform);
    setForm({
      name: platform.name,
      slug: platform.slug,
      color: platform.color,
      logoDataUrl: platform.logoDataUrl ?? null,
      commissionRate: String(platform.commissionRate),
      fixedFee: String(platform.fixedFee),
      notes: platform.notes ?? "",
      active: platform.active,
    });
    setSlugTouched(true);
    setFormError(null);
    setModalOpen(true);
  }

  function handleLogoUpload(event: ChangeEvent<HTMLInputElement>) {
    setFormError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_LOGO_BYTES) {
      setFormError(
        "A imagem escolhida ultrapassa 500 KB. Envie uma logomarca menor (PNG, JPG, WebP ou SVG)."
      );
      event.target.value = "";
      return;
    }

    const allowedTypes = new Set([
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/webp",
      "image/svg+xml",
      "image/gif",
    ]);
    if (!allowedTypes.has(file.type)) {
      setFormError(
        "Formato não suportado. Envie uma imagem PNG, JPG, WebP, GIF ou SVG."
      );
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({
          ...prev,
          logoDataUrl: reader.result as string,
        }));
      }
    };
    reader.onerror = () => {
      setFormError("Não foi possível ler o arquivo da logomarca.");
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (form.name.trim().length < 2) {
      setFormError("O nome da plataforma deve ter pelo menos 2 caracteres.");
      return;
    }

    const commissionRate = parseNum(form.commissionRate);
    const fixedFee = parseNum(form.fixedFee);

    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
      setFormError("A comissão deve estar entre 0% e 100%.");
      return;
    }

    if (!Number.isFinite(fixedFee) || fixedFee < 0) {
      setFormError("A taxa fixa não pode ser negativa.");
      return;
    }

    setSaving(true);
    try {
      const url = editing
        ? `/api/platforms/${editing.id}`
        : "/api/platforms";
      const method = editing ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          slug: form.slug.trim() || slugify(form.name),
          color: form.color,
          logoDataUrl: form.logoDataUrl,
          commissionRate,
          fixedFee,
          notes: form.notes.trim(),
          active: form.active,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setFormError(data.error ?? "Não foi possível salvar a plataforma.");
        return;
      }

      if (editing) {
        setPlatforms((prev) =>
          prev.map((item) => (item.id === editing.id ? data.platform : item))
        );
      } else {
        setPlatforms((prev) => [...prev, data.platform]);
      }
      setModalOpen(false);
    } catch {
      setFormError("Erro de comunicação com o servidor.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(platform: PlatformDTO) {
    try {
      const response = await fetch(`/api/platforms/${platform.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !platform.active }),
      });
      const data = await response.json();
      if (response.ok) {
        setPlatforms((prev) =>
          prev.map((item) => (item.id === platform.id ? data.platform : item))
        );
      }
    } catch {
      // Silencioso; estado permanece consistente
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(`/api/platforms/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        setDeleteError(data.error ?? "Não foi possível excluir a plataforma.");
        return;
      }
      setPlatforms((prev) => prev.filter((item) => item.id !== deleteTarget.id));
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
            Plataformas de Venda
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cadastre quantas plataformas precisar (Shopee, Mercado Livre, TikTok
            Shop, Amazon, etc.) com comissão e taxa fixa base.
          </p>
        </div>

        {canCreate ? (
          <IconHintButton
            onClick={openCreateModal}
            hint="Cadastrar nova plataforma"
            icon={<Plus className="h-4 w-4" aria-hidden="true" />}
            variant="primary"
            hintPosition="bottom"
            hintAlign="right"
          />
        ) : null}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <search className="w-full sm:max-w-sm">
            <label htmlFor={searchInputId} className="sr-only">
              Buscar plataforma por nome ou identificador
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
                placeholder="Buscar plataforma..."
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </search>

          <p className="text-xs font-medium text-slate-500">
            {filteredPlatforms.length} plataforma(s)
          </p>
        </div>

        {filteredPlatforms.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Store className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhuma plataforma encontrada
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Adicione novas plataformas para configurar suas taxas e regras de
              precificação.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Plataforma</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3 text-right">Comissão (%)</th>
                  <th className="px-4 py-3 text-right">Taxa Fixa (R$)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tabelas (Frete / Taxas)</th>
                  <th className="px-4 py-3">Observações</th>
                  {canEdit || canDelete ? (
                    <th className="px-4 py-3 text-right">Ações</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPlatforms.map((platform) => (
                  <tr key={platform.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-200"
                          style={{ backgroundColor: platform.color }}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-slate-900">
                          {platform.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {platform.slug}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-800">
                      {platform.commissionRate.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-800">
                      R$ {platform.fixedFee.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(platform)}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                            platform.active
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {platform.active ? "Ativa" : "Inativa"}
                        </button>
                      ) : (
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            platform.active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {platform.active ? "Ativa" : "Inativa"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {canViewShipping || canViewFees ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canViewShipping ? (
                            <Link
                              href={`/plataformas/${platform.id}/frete`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Custos de Frete</span>
                              <span className="rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs">
                                {platform.shippingTableCount ?? 0}
                              </span>
                            </Link>
                          ) : null}
                          {canViewFees ? (
                            <Link
                              href={`/plataformas/${platform.id}/taxas`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              <Percent className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Taxas Variáveis</span>
                              <span className="rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs">
                                {platform.feeTableCount ?? 0}
                              </span>
                            </Link>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-500">
                      {platform.notes ?? "—"}
                    </td>
                    {canEdit || canDelete ? (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(platform)}
                              aria-label={`Editar ${platform.name}`}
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
                                setDeleteTarget(platform);
                              }}
                              aria-label={`Excluir ${platform.name}`}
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

      {/* Modal Criar/Editar Plataforma */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar ${editing.name}` : "Adicionar Plataforma"}
        titleId={modalTitleId}
        description="Configure identificação e parâmetros iniciais para precificação neste canal."
        closedBy="closerequest"
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="plat-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Nome da Plataforma{" "}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id="plat-name"
                type="text"
                autoFocus
                required
                value={form.name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    name: nextName,
                    slug: slugTouched ? prev.slug : slugify(nextName),
                  }));
                }}
                placeholder="Ex: Amazon Brasil"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="plat-slug"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Slug identificador
              </label>
              <input
                id="plat-slug"
                type="text"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm((prev) => ({ ...prev, slug: e.target.value }));
                }}
                placeholder="amazon-brasil"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="plat-commission"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Comissão padrão (%)
              </label>
              <input
                id="plat-commission"
                type="text"
                inputMode="decimal"
                value={form.commissionRate}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, commissionRate: e.target.value }))
                }
                placeholder="15.00"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="plat-fee"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Taxa fixa (R$)
              </label>
              <input
                id="plat-fee"
                type="text"
                inputMode="decimal"
                value={form.fixedFee}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, fixedFee: e.target.value }))
                }
                placeholder="4.00"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="plat-color"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Cor do canal
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="plat-color"
                  type="color"
                  value={form.color}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, color: e.target.value }))
                  }
                  className="h-11 w-14 cursor-pointer rounded-xl border border-slate-300 bg-white p-1"
                />
                <span className="font-mono text-xs text-slate-600">
                  {form.color}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-sm font-medium text-slate-700">
              Logomarca da Plataforma
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Opcional — exibida nos Relatórios do Gestor (nas demais telas é
              usada a cor do canal). PNG, JPG, WebP ou SVG até 500 KB.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
                {form.logoDataUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.logoDataUrl}
                      alt="Prévia da logomarca da plataforma"
                      className="h-full w-full object-contain"
                    />
                  </>
                ) : (
                  <Store
                    className="h-5 w-5"
                    style={{ color: form.color }}
                    aria-hidden="true"
                  />
                )}
              </div>

              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100">
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {form.logoDataUrl ? "Trocar Logomarca" : "Enviar Logomarca"}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />
              </label>

              {form.logoDataUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({ ...prev, logoDataUrl: null }))
                  }
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remover</span>
                </button>
              ) : null}
            </div>
          </div>

          <div>
            <label
              htmlFor="plat-notes"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Observações
            </label>
            <textarea
              id="plat-notes"
              rows={3}
              value={form.notes}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, notes: e.target.value }))
              }
              placeholder="Regras de comissão, faixas de preço ou frete..."
              className="w-full rounded-xl border border-slate-300 p-3 text-slate-900"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <input
              id="plat-active"
              type="checkbox"
              checked={form.active}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, active: e.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
            />
            <label
              htmlFor="plat-active"
              className="text-sm font-medium text-slate-700"
            >
              Plataforma ativa para precificação
            </label>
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
            <SaveButton loading={saving} label="Salvar plataforma" />
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Excluir plataforma"
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir a plataforma "${deleteTarget.name}"?`
            : ""
        }
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
