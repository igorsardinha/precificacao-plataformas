import { BookOpen, Compass, Home } from "lucide-react";
import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </div>

        <p className="mt-4 font-mono text-xs font-bold uppercase tracking-widest text-indigo-600">
          Erro 404
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Página não encontrada
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          O endereço que você tentou acessar não existe ou foi movido. Use os
          atalhos abaixo para continuar navegando.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Ir ao Dashboard</span>
          </Link>

          <Link
            href="/manual"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Manual de Uso</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
