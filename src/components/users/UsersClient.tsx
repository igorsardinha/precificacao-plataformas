"use client";

import { Eye, EyeOff, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SaveButton } from "@/components/ui/SaveButton";
import { formatDatePtBr } from "@/lib/date-format";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roleId: string;
  createdAt: string;
  updatedAt: string;
  role: {
    id: string;
    name: string;
    slug: string;
    isSystem: boolean;
  };
}

export interface RoleOption {
  id: string;
  name: string;
  slug: string;
}

interface UsersClientProps {
  initialUsers: UserRow[];
  roles: RoleOption[];
  currentUserId: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

interface UserFormValues {
  name: string;
  email: string;
  password: string;
  roleId: string;
  active: boolean;
}

export function UsersClient({
  initialUsers,
  roles,
  currentUserId,
  canCreate,
  canEdit,
  canDelete,
}: UsersClientProps) {
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [searchTerm, setSearchTerm] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form, setForm] = useState<UserFormValues>({
    name: "",
    email: "",
    password: "",
    roleId: roles[0]?.id ?? "",
    active: true,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const modalTitleId = useId();
  const searchInputId = useId();

  const q = searchTerm.trim().toLowerCase();
  const filteredUsers = q
    ? users.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.role.name.toLowerCase().includes(q)
      )
    : users;

  function openCreateModal() {
    setEditing(null);
    setForm({
      name: "",
      email: "",
      password: "",
      roleId: roles[0]?.id ?? "",
      active: true,
    });
    setShowPassword(false);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(user: UserRow) {
    setEditing(user);
    setForm({
      name: user.name,
      email: user.email,
      password: "",
      roleId: user.roleId,
      active: user.active,
    });
    setShowPassword(false);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (form.name.trim().length < 2) {
      setFormError("O nome deve ter pelo menos 2 caracteres.");
      return;
    }

    if (!form.email.trim()) {
      setFormError("Informe um e-mail válido.");
      return;
    }

    if (!editing && form.password.length < 8) {
      setFormError("A senha inicial deve ter pelo menos 8 caracteres.");
      return;
    }

    if (editing && form.password.length > 0 && form.password.length < 8) {
      setFormError("A nova senha deve ter pelo menos 8 caracteres.");
      return;
    }

    if (!form.roleId) {
      setFormError("Selecione um perfil de acesso.");
      return;
    }

    setSaving(true);
    try {
      const url = editing ? `/api/users/${editing.id}` : "/api/users";
      const method = editing ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        email: form.email.trim(),
        roleId: form.roleId,
        active: form.active,
      };
      if (!editing || form.password.length > 0) {
        payload.password = form.password;
      }

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        setFormError(data.error ?? "Não foi possível salvar o usuário.");
        return;
      }

      if (editing) {
        setUsers((prev) =>
          prev.map((item) => (item.id === editing.id ? data.user : item))
        );
      } else {
        setUsers((prev) => [data.user, ...prev]);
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
      const response = await fetch(`/api/users/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        setDeleteError(data.error ?? "Não foi possível excluir o usuário.");
        return;
      }

      setUsers((prev) => prev.filter((item) => item.id !== deleteTarget.id));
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
            Usuários
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Gerencie contas de acesso, status e vinculação aos perfis de
            permissão.
          </p>
        </div>

        {canCreate ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Usuário</span>
          </button>
        ) : null}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <search className="w-full sm:max-w-sm">
            <label htmlFor={searchInputId} className="sr-only">
              Buscar usuário por nome, e-mail ou perfil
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
                placeholder="Buscar por nome, e-mail ou perfil..."
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </search>

          <p className="text-xs font-medium text-slate-500">
            {filteredUsers.length} usuário(s)
          </p>
        </div>

        {filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              Nenhum usuário encontrado
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Tente outro termo de pesquisa ou crie um novo usuário.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Nome</th>
                  <th className="px-4 py-3">E-mail</th>
                  <th className="px-4 py-3">Perfil</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Criado em</th>
                  {canEdit || canDelete ? (
                    <th className="px-4 py-3 text-right">Ações</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredUsers.map((user) => {
                  const isSelf = user.id === currentUserId;
                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {user.name}
                        {isSelf ? (
                          <span className="ml-2 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                            Você
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{user.email}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                          {user.role.name}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            user.active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {user.active ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDatePtBr(user.createdAt)}
                      </td>
                      {canEdit || canDelete ? (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(user)}
                                aria-label={`Editar ${user.name}`}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </button>
                            ) : null}
                            {canDelete ? (
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(user);
                                }}
                                aria-label={`Excluir ${user.name}`}
                                title={
                                  isSelf
                                    ? "Você não pode excluir a própria conta"
                                    : undefined
                                }
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-red-600 transition hover:border-red-200 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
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
      </div>

      {/* Modal Criar/Editar Usuário */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar ${editing.name}` : "Novo Usuário"}
        titleId={modalTitleId}
        description="Defina os dados de login e o perfil de permissões do usuário."
        closedBy="closerequest"
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="user-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Nome completo{" "}
              <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <input
              id="user-name"
              type="text"
              autoFocus
              required
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, name: e.target.value }))
              }
              placeholder="Ex: Maria Oliveira"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="user-email"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              E-mail <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <input
              id="user-email"
              type="email"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={form.email}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, email: e.target.value }))
              }
              placeholder="maria@empresa.com.br"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="user-role"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Perfil de Acesso{" "}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <select
                id="user-role"
                value={form.roleId}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, roleId: e.target.value }))
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-slate-900"
              >
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="user-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                {editing ? "Nova Senha (opcional)" : "Senha"}{" "}
                {!editing ? (
                  <span aria-hidden="true" className="text-red-600">*</span>
                ) : null}
              </label>
              <div className="relative">
                <input
                  id="user-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  required={!editing}
                  value={form.password}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, password: e.target.value }))
                  }
                  placeholder={
                    editing ? "Deixe em branco para manter" : "Mínimo 8 caracteres"
                  }
                  aria-describedby="user-password-hint"
                  className="min-h-11 w-full rounded-xl border border-slate-300 pr-11 pl-3.5 text-slate-900"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <span id="user-password-hint" className="mt-1 block text-xs text-slate-500">
                Mínimo de 8 caracteres.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <input
              id="user-active"
              type="checkbox"
              disabled={editing?.id === currentUserId}
              checked={form.active}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, active: e.target.checked }))
              }
              className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
            />
            <label
              htmlFor="user-active"
              className="text-sm font-medium text-slate-700"
            >
              Usuário ativo para acessar o sistema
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
            <SaveButton loading={saving} label="Salvar usuário" />
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Excluir usuário"
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir o usuário "${deleteTarget.name}" (${deleteTarget.email})?`
            : ""
        }
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
