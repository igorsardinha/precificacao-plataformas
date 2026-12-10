"use client";

import { ArrowLeft, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import type { PricingOptionDTO } from "@/lib/serializers";

type OptionKind = "table_type" | "pricing_type";

interface PricingOptionsClientProps {
  initialTableTypes: PricingOptionDTO[];
  initialPricingTypes: PricingOptionDTO[];
  canManage: boolean;
}

const KIND_META: Record<
  OptionKind,
  {
    title: string;
    singular: string;
    description: string;
    placeholder: string;
    newButtonLabel: string;
  }
> = {
  table_type: {
    title: "Tipos de Tabela",
    singular: "Tipo de Tabela",
    description:
      "Classifique as tabelas criadas na calculadora (ex.: Padrão, Promocional, Campanha, Atacado).",
    placeholder: "Ex.: Promocional Black Friday",
    newButtonLabel: "Novo Tipo de Tabela",
  },
  pricing_type: {
    title: "Tipos de Precificação",
    singular: "Tipo de Precificação",
    description:
      "Defina as modalidades de anúncio ou estratégia de preço (ex.: Clássico, Premium, Full, Normal).",
    placeholder: "Ex.: Premium Full",
    newButtonLabel: "Novo Tipo de Precificação",
  },
};

export function PricingOptionsClient({
  initialTableTypes,
  initialPricingTypes,
  canManage,
}: PricingOptionsClientProps) {
  const [tableTypes, setTableTypes] =
    useState<PricingOptionDTO[]>(initialTableTypes);
  const [pricingTypes, setPricingTypes] =
    useState<PricingOptionDTO[]>(initialPricingTypes);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalKind, setModalKind] = useState<OptionKind>("table_type");
  const [editing, setEditing] = useState<PricingOptionDTO | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [activeInput, setActiveInput] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    kind: OptionKind;
    item: PricingOptionDTO;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const modalTitleId = useId();

  function getList(kind: OptionKind) {
    return kind === "table_type" ? tableTypes : pricingTypes;
  }

  function updateList(
    kind: OptionKind,
    updater: (prev: PricingOptionDTO[]) => PricingOptionDTO[]
  ) {
    if (kind === "table_type") {
      setTableTypes(updater);
    } else {
      setPricingTypes(updater);
    }
  }

  function sortOptions(items: PricingOptionDTO[]): PricingOptionDTO[] {
    return [...items].sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.name.localeCompare(b.name, "pt-BR");
    });
  }

  function openCreateModal(kind: OptionKind) {
    setModalKind(kind);
    setEditing(null);
    setNameInput("");
    setActiveInput(true);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(kind: OptionKind, item: PricingOptionDTO) {
    setModalKind(kind);
    setEditing(item);
    setNameInput(item.name);
    setActiveInput(item.active);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = nameInput.trim();
    if (trimmed.length < 2) {
      setFormError("O nome deve ter pelo menos 2 caracteres.");
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const isEdit = editing !== null;
      const response = await fetch(
        isEdit ? `/api/pricing-options/${editing.id}` : "/api/pricing-options",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: modalKind,
            name: trimmed,
            active: activeInput,
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        setFormError(data.error ?? "Não foi possível salvar o cadastro.");
        return;
      }

      const savedItem: PricingOptionDTO = data.item;
      updateList(modalKind, (prev) =>
        sortOptions(
          isEdit
            ? prev.map((it) => (it.id === savedItem.id ? savedItem : it))
            : [...prev, savedItem]
        )
      );
      setModalOpen(false);
    } catch {
      setFormError("Erro de comunicação com o servidor.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(kind: OptionKind, item: PricingOptionDTO) {
    try {
      const response = await fetch(`/api/pricing-options/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          active: !item.active,
        }),
      });
      const data = await response.json();
      if (response.ok && data.item) {
        const updated: PricingOptionDTO = data.item;
        updateList(kind, (prev) =>
          sortOptions(prev.map((it) => (it.id === updated.id ? updated : it)))
        );
      }
    } catch {
      // mantém estado atual em erro transitório
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(
        `/api/pricing-options/${deleteTarget.item.id}?kind=${deleteTarget.kind}`,
        { method: "DELETE" }
      );
      const data = await response.json();
      if (!response.ok) {
        setDeleteError(data.error ?? "Não foi possível excluir o cadastro.");
        return;
      }

      updateList(deleteTarget.kind, (prev) =>
        prev.filter((it) => it.id !== deleteTarget.item.id)
      );
      setDeleteTarget(null);
    } catch {
      setDeleteError("Erro de comunicação com o servidor.");
    } finally {
      setDeleting(false);
    }
  }

  const meta = KIND_META[modalKind];
  const panels: OptionKind[] = ["table_type", "pricing_type"];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/calculadora"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voltar para Calculadora</span>
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Tipos de Tabela e de Precificação
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cadastre, renomeie ou desative os tipos utilizados ao salvar e
            recuperar tabelas na calculadora.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {panels.map((kind) => {
          const panelMeta = KIND_META[kind];
          const items = getList(kind);

          return (
            <section
              key={kind}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs"
            >
              <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Tags
                      className="h-4 w-4 text-indigo-600"
                      aria-hidden="true"
                    />
                    <h2 className="text-base font-semibold text-slate-900">
                      {panelMeta.title}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                      {items.length}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {panelMeta.description}
                  </p>
                </div>

                {canManage ? (
                  <button
                    type="button"
                    onClick={() => openCreateModal(kind)}
                    className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Novo</span>
                  </button>
                ) : null}
              </div>

              {items.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Nenhum {panelMeta.singular.toLowerCase()} cadastrado.
                </div>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.usageCount === 1
                            ? "1 tabela vinculada"
                            : `${item.usageCount} tabelas vinculadas`}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(kind, item)}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                              item.active
                                ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            }`}
                          >
                            {item.active ? "Ativo" : "Inativo"}
                          </button>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              item.active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {item.active ? "Ativo" : "Inativo"}
                          </span>
                        )}

                        {canManage ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(kind, item)}
                              aria-label={`Editar ${panelMeta.singular} ${item.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget({ kind, item });
                              }}
                              aria-label={`Excluir ${panelMeta.singular} ${item.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-red-600 transition hover:border-red-200 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar ${meta.singular}` : meta.newButtonLabel}
        titleId={modalTitleId}
        description={meta.description}
        closedBy="closerequest"
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="opt-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Nome{" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              id="opt-name"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={meta.placeholder}
              maxLength={80}
              required
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <input
              id="opt-active"
              type="checkbox"
              checked={activeInput}
              onChange={(e) => setActiveInput(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
            />
            <label
              htmlFor="opt-active"
              className="text-sm font-medium text-slate-700"
            >
              Disponível para novas tabelas na calculadora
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
            <SaveButton loading={saving} label={`Salvar ${meta.singular}`} />
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={
          deleteTarget
            ? `Excluir ${KIND_META[deleteTarget.kind].singular}`
            : "Excluir"
        }
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir "${deleteTarget.item.name}"? As tabelas salvas que usavam este nome permanecerão gravadas sem este vínculo.`
            : ""
        }
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
