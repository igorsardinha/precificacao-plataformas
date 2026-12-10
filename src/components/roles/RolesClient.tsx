"use client";

import { Lock, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import { slugify } from "@/lib/validators";

export interface RoleRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isSystem: boolean;
  userCount: number;
  permissionCodes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PermissionItem {
  id: string;
  code: string;
  name: string;
  module: string;
  description: string | null;
}

interface RolesClientProps {
  initialRoles: RoleRow[];
  permissions: PermissionItem[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export function RolesClient({
  initialRoles,
  permissions,
  canCreate,
  canEdit,
  canDelete,
}: RolesClientProps) {
  const [roles, setRoles] = useState<RoleRow[]>(initialRoles);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RoleRow | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RoleRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const modalTitleId = useId();

  const groupedPermissions = permissions.reduce<Record<string, PermissionItem[]>>(
    (acc, perm) => {
      if (!acc[perm.module]) acc[perm.module] = [];
      acc[perm.module].push(perm);
      return acc;
    },
    {}
  );

  function openCreateModal() {
    setEditing(null);
    setName("");
    setSlug("");
    setSlugTouched(false);
    setDescription("");
    setSelectedCodes(new Set(["dashboard:view"]));
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(role: RoleRow) {
    setEditing(role);
    setName(role.name);
    setSlug(role.slug);
    setSlugTouched(true);
    setDescription(role.description ?? "");
    setSelectedCodes(new Set(role.permissionCodes));
    setFormError(null);
    setModalOpen(true);
  }

  function togglePermission(code: string) {
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  function toggleModule(items: PermissionItem[]) {
    const allSelected = items.every((p) => selectedCodes.has(p.code));
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      for (const item of items) {
        if (allSelected) next.delete(item.code);
        else next.add(item.code);
      }
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (name.trim().length < 2) {
      setFormError("O nome do perfil deve ter pelo menos 2 caracteres.");
      return;
    }

    setSaving(true);
    try {
      const url = editing ? `/api/roles/${editing.id}` : "/api/roles";
      const method = editing ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim() || slugify(name),
          description: description.trim(),
          permissionCodes: Array.from(selectedCodes),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setFormError(data.error ?? "Não foi possível salvar o perfil.");
        return;
      }

      if (editing) {
        setRoles((prev) =>
          prev.map((item) => (item.id === editing.id ? data.role : item))
        );
      } else {
        setRoles((prev) => [...prev, data.role]);
      }

      setModalOpen(false);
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
      const response = await fetch(`/api/roles/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        setDeleteError(data.error ?? "Não foi possível excluir o perfil.");
        return;
      }

      setRoles((prev) => prev.filter((item) => item.id !== deleteTarget.id));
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
            Perfis e Permissões
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Defina perfis de acesso personalizados e controle exatamente o que
            cada grupo pode visualizar ou alterar.
          </p>
        </div>

        {canCreate ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Perfil</span>
          </button>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {roles.map((role) => (
          <article
            key={role.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">
                        {role.name}
                      </h2>
                      {role.isSystem ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Sistema
                        </span>
                      ) : null}
                    </div>
                    <p className="font-mono text-xs text-slate-500">
                      {role.slug}
                    </p>
                  </div>
                </div>

                {canEdit || canDelete ? (
                  <div className="flex items-center gap-1.5">
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => openEditModal(role)}
                        aria-label={`Editar perfil ${role.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                    {canDelete && !role.isSystem ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(role);
                        }}
                        aria-label={`Excluir perfil ${role.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-red-600 transition hover:border-red-200 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <p className="mt-3 text-sm text-slate-600">
                {role.description ?? "Sem descrição cadastrada."}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
              <span>
                <strong className="font-semibold text-slate-800">
                  {role.permissionCodes.length}
                </strong>{" "}
                permissão(ões)
              </span>
              <span>
                <strong className="font-semibold text-slate-800">
                  {role.userCount}
                </strong>{" "}
                usuário(s) vinculado(s)
              </span>
            </div>
          </article>
        ))}
      </div>

      {/* Modal Criar/Editar Perfil e Matriz de Permissões */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar Perfil: ${editing.name}` : "Novo Perfil"}
        titleId={modalTitleId}
        description="Selecione as permissões granulares concedidas a este perfil."
        closedBy="closerequest"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="role-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Nome do Perfil{" "}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id="role-name"
                type="text"
                autoFocus
                required
                value={name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setName(nextName);
                  if (!slugTouched) setSlug(slugify(nextName));
                }}
                placeholder="Ex: Analista Financeiro"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="role-slug"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Identificador (slug)
              </label>
              <input
                id="role-slug"
                type="text"
                disabled={Boolean(editing?.isSystem)}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="analista-financeiro"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm text-slate-900 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="role-desc"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Descrição
            </label>
            <input
              id="role-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Resumo das responsabilidades deste perfil"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">
                Matriz de Permissões ({selectedCodes.size} selecionada(s))
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(groupedPermissions).map(([moduleName, items]) => {
                const allSelected = items.every((p) =>
                  selectedCodes.has(p.code)
                );
                return (
                  <fieldset
                    key={moduleName}
                    className="rounded-xl border border-slate-200 p-3.5"
                  >
                    <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-700">
                      {moduleName}
                    </legend>
                    <div className="mb-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => toggleModule(items)}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        {allSelected ? "Desmarcar módulo" : "Marcar módulo"}
                      </button>
                    </div>
                    <div className="space-y-2">
                      {items.map((perm) => (
                        <div key={perm.code} className="flex items-start gap-2.5">
                          <input
                            id={`perm-${perm.code}`}
                            type="checkbox"
                            checked={selectedCodes.has(perm.code)}
                            onChange={() => togglePermission(perm.code)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-indigo-600"
                          />
                          <label
                            htmlFor={`perm-${perm.code}`}
                            className="cursor-pointer text-sm leading-tight text-slate-700"
                          >
                            <span className="block font-medium text-slate-900">
                              {perm.name}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              {perm.code}
                            </span>
                          </label>
                        </div>
                      ))}
                    </div>
                  </fieldset>
                );
              })}
            </div>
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
            <SaveButton loading={saving} label="Salvar perfil" />
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Excluir perfil"
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir o perfil "${deleteTarget.name}"?`
            : ""
        }
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
