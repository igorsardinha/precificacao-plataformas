export default function DashboardLoading() {
  return (
    <div
      className="animate-pulse space-y-6"
      role="status"
      aria-label="Carregando página"
    >
      {/* Cabeçalho skeleton */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-64 rounded-xl bg-slate-200" />
          <div className="h-4 w-96 max-w-full rounded-lg bg-slate-200/70" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-slate-200" />
      </div>

      {/* 4 cards KPI skeleton */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="h-3 w-28 rounded bg-slate-200/80" />
            <div className="mt-3 h-7 w-24 rounded-lg bg-slate-200" />
            <div className="mt-2 h-3 w-36 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      {/* Barra de filtros skeleton */}
      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="h-10 flex-1 min-w-[200px] rounded-xl bg-slate-100" />
        <div className="h-10 w-40 rounded-xl bg-slate-100" />
        <div className="h-10 w-32 rounded-xl bg-slate-100" />
      </div>

      {/* Tabela skeleton */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="h-11 border-b border-slate-200 bg-slate-50" />
        <div className="divide-y divide-slate-100 p-4">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="flex items-center gap-4 py-3">
              <div className="h-4 w-24 rounded bg-slate-200/80" />
              <div className="h-4 flex-1 rounded bg-slate-100" />
              <div className="h-4 w-20 rounded bg-slate-200/70" />
              <div className="h-4 w-20 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>

      <span className="sr-only">Carregando conteúdo...</span>
    </div>
  );
}
