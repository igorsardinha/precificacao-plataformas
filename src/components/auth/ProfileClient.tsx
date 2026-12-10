"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { SaveButton } from "@/components/ui/SaveButton";
import type { AuthUser } from "@/lib/auth";

export function ProfileClient({
  user,
  initialActiveSessionsCount,
}: {
  user: AuthUser;
  initialActiveSessionsCount: number;
}) {
  const router = useRouter();
  const [usesDefaultPassword, setUsesDefaultPassword] = useState(
    user.usesDefaultPassword
  );
  const [activeSessionsCount, setActiveSessionsCount] = useState(
    initialActiveSessionsCount
  );

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [showPasswords, setShowPasswords] = useState(false);

  const [saving, setSaving] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setSaving(true);

    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          revokeOtherSessions,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        setErrorMessage(payload.error ?? "Não foi possível alterar a senha.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setUsesDefaultPassword(false);
      if (revokeOtherSessions) {
        setActiveSessionsCount(1);
      }

      const extra =
        payload.revokedSessions > 0
          ? ` ${payload.revokedSessions} outra(s) sessão(ões) foi(ram) encerrada(s).`
          : "";
      setSuccessMessage(`Senha atualizada com sucesso.${extra}`);
      router.refresh();
    } catch {
      setErrorMessage("Erro de conexão ao atualizar a senha.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRevokeOtherSessions() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setRevoking(true);

    try {
      const response = await fetch("/api/auth/sessions", {
        method: "DELETE",
      });
      const payload = await response.json();
      if (!response.ok) {
        setErrorMessage(
          payload.error ?? "Não foi possível encerrar outras sessões."
        );
        return;
      }

      setActiveSessionsCount(1);
      setSuccessMessage(
        `${payload.revokedCount} outra(s) sessão(ões) encerrada(s) com sucesso.`
      );
    } catch {
      setErrorMessage("Erro de conexão ao encerrar sessões.");
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Meu Perfil e Segurança
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Gerencie sua senha de acesso e acompanhe suas sessões conectadas.
        </p>
      </div>

      {usesDefaultPassword ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold">
              Você ainda está usando a senha padrão inicial (`Admin@123`)
            </p>
            <p className="mt-0.5 text-xs text-amber-900">
              Por segurança em produção, defina imediatamente uma senha pessoal
              forte abaixo.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-1">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-900">
                {user.name}
              </h2>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
          </div>

          <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Perfil</dt>
              <dd className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {user.role.name}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Permissões ativas</dt>
              <dd className="font-semibold tabular-nums text-slate-900">
                {user.permissions.length}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Sessões ativas</dt>
              <dd className="font-semibold tabular-nums text-slate-900">
                {activeSessionsCount}
              </dd>
            </div>
          </dl>

          {activeSessionsCount > 1 ? (
            <button
              type="button"
              onClick={handleRevokeOtherSessions}
              disabled={revoking}
              className="mt-5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {revoking
                ? "Encerrando..."
                : "Encerrar outras sessões conectadas"}
            </button>
          ) : null}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          <div className="mb-5 flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <KeyRound
                className="h-5 w-5 text-indigo-600"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Alterar Senha
                </h2>
                <p className="text-xs text-slate-500">
                  Mínimo de 6 caracteres. Evite senhas fáceis ou reutilizadas.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Ocultar
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Mostrar
                </>
              )}
            </button>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label
                htmlFor="profile-current-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Senha atual{" "}
                <span aria-hidden="true" className="text-red-600">
                  *
                </span>
              </label>
              <input
                id="profile-current-password"
                type={showPasswords ? "text" : "password"}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Digite sua senha atual"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-new-password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Nova senha{" "}
                  <span aria-hidden="true" className="text-red-600">
                    *
                  </span>
                </label>
                <input
                  id="profile-new-password"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Pelo menos 6 caracteres"
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-confirm-password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Confirmar nova senha{" "}
                  <span aria-hidden="true" className="text-red-600">
                    *
                  </span>
                </label>
                <input
                  id="profile-confirm-password"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={revokeOtherSessions}
                onChange={(e) => setRevokeOtherSessions(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Encerrar outras sessões conectadas em outros navegadores
            </label>

            {errorMessage ? (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {errorMessage}
              </p>
            ) : null}

            {successMessage ? (
              <p
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
              >
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>{successMessage}</span>
              </p>
            ) : null}

            <div className="flex justify-end pt-2">
              <SaveButton
                loading={saving}
                label="Salvar nova senha"
                loadingLabel="Salvando senha..."
              />
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
