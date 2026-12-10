"use client";

import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_LABELS,
  type AuditAction,
  type AuditEntity,
} from "@/lib/audit";
import { formatDateTimePtBr } from "@/lib/date-format";

export interface AuditLogRow {
  id: number;
  userId: string | null;
  userName: string;
  userEmail: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  summary: string;
  details: unknown;
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditStats {
  activeSessions: number;
  expiredSessions: number;
  blockedLoginKeys: number;
}

function actionBadgeClass(action: string): string {
  switch (action) {
    case "CREATE":
      return "bg-emerald-50 text-emerald-700";
    case "UPDATE":
    case "PASSWORD_CHANGE":
      return "bg-indigo-50 text-indigo-700";
    case "DELETE":
    case "LOGIN_FAILED":
      return "bg-rose-50 text-rose-700";
    case "IMPORT":
      return "bg-sky-50 text-sky-700";
    case "CLEANUP":
      return "bg-amber-50 text-amber-800";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

export function AuditLogsClient({
  initialLogs,
  initialTotal,
  initialStats,
}: {
  initialLogs: AuditLogRow[];
  initialTotal: number;
  initialStats: AuditStats;
}) {
  const [logs, setLogs] = useState<AuditLogRow[]>(initialLogs);
  const [total, setTotal] = useState(initialTotal);
  const [stats, setStats] = useState<AuditStats>(initialStats);
  const [page, setPage] = useState(1);
  const pageSize = 40;

  const [entityFilter, setEntityFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function fetchLogs(params: {
    nextPage: number;
    nextEntity: string;
    nextAction: string;
    nextQuery: string;
  }) {
    setLoading(true);
    setErrorMessage(null);
    try {
      const sp = new URLSearchParams();
      sp.set("page", String(params.nextPage));
      sp.set("pageSize", String(pageSize));
      if (params.nextEntity !== "all") sp.set("entity", params.nextEntity);
      if (params.nextAction !== "all") sp.set("action", params.nextAction);
      if (params.nextQuery.trim()) sp.set("q", params.nextQuery.trim());

      const response = await fetch(`/api/audit?${sp.toString()}`);
      const payload = await response.json();
      if (!response.ok) {
        setErrorMessage(
          payload.error ?? "Não foi possível carregar os registros."
        );
        return;
      }

      setLogs(payload.logs);
      setTotal(payload.total);
      setStats(payload.stats);
      setPage(payload.page);
    } catch {
      setErrorMessage("Erro de conexão ao consultar auditoria.");
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    setAppliedSearch(searchInput);
    void fetchLogs({
      nextPage: 1,
      nextEntity: entityFilter,
      nextAction: actionFilter,
      nextQuery: searchInput,
    });
  }

  async function handleRunCleanup() {
    setCleaning(true);
    setFeedback(null);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/maintenance/cleanup", {
        method: "POST",
      });
      const payload = await response.json();
      if (!response.ok) {
        setErrorMessage(
          payload.error ?? "Não foi possível executar a limpeza."
        );
        return;
      }

      setFeedback(
        `Limpeza concluída: ${payload.deletedSessions} sessão(ões) expirada(s), ${payload.deletedLoginAttempts} tentativa(s) de login e ${payload.deletedAuditLogs} registro(s) antigo(s) removido(s).`
      );
      await fetchLogs({
        nextPage: 1,
        nextEntity: entityFilter,
        nextAction: actionFilter,
        nextQuery: appliedSearch,
      });
    } catch {
      setErrorMessage("Erro de conexão ao executar limpeza.");
    } finally {
      setCleaning(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Auditoria e Manutenção
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Histórico de alterações críticas, acessos e limpeza de sessões
            expiradas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              fetchLogs({
                nextPage: page,
                nextEntity: entityFilter,
                nextAction: actionFilter,
                nextQuery: appliedSearch,
              })
            }
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Atualizar
          </button>

          <button
            type="button"
            onClick={handleRunCleanup}
            disabled={cleaning}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {cleaning ? "Limpando..." : "Limpar sessões expiradas"}
          </button>
        </div>
      </div>

      {feedback ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {feedback}
        </p>
      ) : null}

      {errorMessage ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Eventos filtrados</span>
            <ScrollText className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {total}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Sessões ativas</span>
            <Activity className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {stats.activeSessions}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Sessões expiradas</span>
            <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {stats.expiredSessions}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Bloqueios de login</span>
            <Lock className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {stats.blockedLoginKeys}
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <form
          onSubmit={handleSearchSubmit}
          className="grid gap-3 md:grid-cols-4"
        >
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar por usuário, e-mail, resumo ou ID..."
              className="min-h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-10 text-sm text-slate-900"
            />
          </div>

          <select
            aria-label="Filtrar por módulo"
            value={entityFilter}
            onChange={(e) => {
              const next = e.target.value;
              setEntityFilter(next);
              void fetchLogs({
                nextPage: 1,
                nextEntity: next,
                nextAction: actionFilter,
                nextQuery: appliedSearch,
              });
            }}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            <option value="all">Todos os módulos</option>
            {Object.entries(AUDIT_ENTITY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por ação"
            value={actionFilter}
            onChange={(e) => {
              const next = e.target.value;
              setActionFilter(next);
              void fetchLogs({
                nextPage: 1,
                nextEntity: entityFilter,
                nextAction: next,
                nextQuery: appliedSearch,
              });
            }}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
          >
            <option value="all">Todas as ações</option>
            {Object.entries(AUDIT_ACTION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2.5">Data / Hora</th>
                <th className="px-3 py-2.5">Usuário</th>
                <th className="px-3 py-2.5">Ação</th>
                <th className="px-3 py-2.5">Módulo</th>
                <th className="px-3 py-2.5">Resumo</th>
                <th className="px-3 py-2.5">IP</th>
                <th className="px-3 py-2.5 text-right">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    <ShieldAlert
                      className="mx-auto mb-2 h-7 w-7 text-slate-300"
                      aria-hidden="true"
                    />
                    Nenhum evento de auditoria encontrado para os filtros
                    atuais.
                  </td>
                </tr>
              ) : (
                logs.map((item) => {
                  const actionLabel =
                    AUDIT_ACTION_LABELS[item.action as AuditAction] ??
                    item.action;
                  const entityLabel =
                    AUDIT_ENTITY_LABELS[item.entity as AuditEntity] ??
                    item.entity;
                  const isExpanded = expandedId === item.id;
                  const hasDetails =
                    item.details !== null && item.details !== undefined;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-600 tabular-nums">
                        {formatDateTimePtBr(item.createdAt)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-900">
                          {item.userName}
                        </p>
                        {item.userEmail ? (
                          <p className="text-xs text-slate-500">
                            {item.userEmail}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${actionBadgeClass(
                            item.action
                          )}`}
                        >
                          {actionLabel}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs font-medium text-slate-700">
                        {entityLabel}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-700">
                        <p>{item.summary}</p>
                        {isExpanded && hasDetails ? (
                          <pre className="mt-2 max-w-md overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] text-slate-100">
                            {JSON.stringify(item.details, null, 2)}
                          </pre>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-slate-500">
                        {item.ipAddress ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {hasDetails ? (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(isExpanded ? null : item.id)
                            }
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            {isExpanded ? "Ocultar" : "Ver JSON"}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>
            Página {page} de {totalPages} ({total} registro(s))
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() =>
                fetchLogs({
                  nextPage: page - 1,
                  nextEntity: entityFilter,
                  nextAction: actionFilter,
                  nextQuery: appliedSearch,
                })
              }
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Anterior
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() =>
                fetchLogs({
                  nextPage: page + 1,
                  nextEntity: entityFilter,
                  nextAction: actionFilter,
                  nextQuery: appliedSearch,
                })
              }
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Próxima
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
