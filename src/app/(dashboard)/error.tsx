"use client";

import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard route error:", error);
  }, [error]);

  return (
    <div className="mx-auto my-12 max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>

      <h1 className="mt-4 text-xl font-bold text-slate-900">
        Ops! Algo deu errado ao carregar esta tela
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Pode ser uma instabilidade momentânea na conexão ou na consulta ao banco
        de dados. Tente novamente em instantes.
      </p>
      {error.digest ? (
        <p className="mt-2 font-mono text-[11px] text-slate-400">
          Código: {error.digest}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Tentar novamente</span>
        </button>

        <Link
          href="/"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>Voltar ao Dashboard</span>
        </Link>
      </div>
    </div>
  );
}
