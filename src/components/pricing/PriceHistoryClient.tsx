"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  History,
  Minus,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { IconHintButton } from "@/components/ui/IconActionButton";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateTimePtBr } from "@/lib/date-format";
import {
  buildPriceHistoryChartPoints,
  buildPriceHistorySummary,
  PRICE_HISTORY_EVENT_LABELS,
  PRICE_HISTORY_SOURCE_LABELS,
  type PriceCostHistoryDTO,
  type PriceHistoryChartPoint,
  type PriceHistoryEventType,
} from "@/lib/price-history";

interface PriceHistoryClientProps {
  initialEntries: PriceCostHistoryDTO[];
  products: Array<{ id: number; sku: string; name: string }>;
  platforms: Array<{ id: number; name: string; color: string }>;
  initialProductId: number | null;
  initialTableReady: boolean;
}

function formatBrl(value: number | null): string {
  if (value === null) return "—";
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function eventBadgeClasses(type: PriceHistoryEventType): string {
  if (type === "cost_base") return "bg-amber-100 text-amber-800";
  if (type === "negotiation") return "bg-emerald-100 text-emerald-800";
  return "bg-indigo-100 text-indigo-800";
}

function EvolutionSvgChart({
  costPoints,
  salePoints,
}: {
  costPoints: PriceHistoryChartPoint[];
  salePoints: PriceHistoryChartPoint[];
}) {
  const allPoints = [...costPoints, ...salePoints];
  if (allPoints.length < 2) return null;

  const width = 760;
  const height = 240;
  const padX = 56;
  const padY = 26;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const values = allPoints.map((p) => p.value);
  const minVal = Math.max(0, Math.min(...values) * 0.9);
  const maxVal = Math.max(minVal + 1, Math.max(...values) * 1.1);

  const times = allPoints.map((p) => Date.parse(p.createdAt));
  const minT = Math.min(...times);
  const maxT = Math.max(minT + 1, Math.max(...times));

  const xOf = (iso: string) =>
    padX + ((Date.parse(iso) - minT) / (maxT - minT)) * plotW;
  const yOf = (val: number) =>
    padY + plotH - ((val - minVal) / (maxVal - minVal)) * plotH;

  const toPolyline = (pts: PriceHistoryChartPoint[]) =>
    pts.map((p) => `${xOf(p.createdAt).toFixed(1)},${yOf(p.value).toFixed(1)}`).join(" ");

  const yTicks = [0, 0.5, 1].map((ratio) => {
    const val = minVal + (maxVal - minVal) * ratio;
    return { y: yOf(val), label: formatBrl(val) };
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900">
          Evolução de Custo vs Preço de Venda
        </h2>
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Custo / Condição
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
            Preço de Venda
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-56 w-full min-w-[520px]"
          role="img"
          aria-label="Gráfico de evolução de custos e preços"
        >
          {yTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={padX}
                x2={width - padX}
                y1={t.y}
                y2={t.y}
                stroke="#e2e8f0"
                strokeDasharray="4 4"
              />
              <text
                x={padX - 8}
                y={t.y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px]"
              >
                {t.label}
              </text>
            </g>
          ))}

          {costPoints.length >= 2 ? (
            <polyline
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.5"
              points={toPolyline(costPoints)}
            />
          ) : null}
          {salePoints.length >= 2 ? (
            <polyline
              fill="none"
              stroke="#4f46e5"
              strokeWidth="2.5"
              points={toPolyline(salePoints)}
            />
          ) : null}

          {costPoints.map((p) => (
            <circle
              key={`c-${p.id}`}
              cx={xOf(p.createdAt)}
              cy={yOf(p.value)}
              r="4.5"
              className="fill-amber-500 stroke-white"
              strokeWidth="1.5"
            >
              <title>
                {p.label} • {PRICE_HISTORY_EVENT_LABELS[p.eventType]}:{" "}
                {formatBrl(p.value)}
              </title>
            </circle>
          ))}

          {salePoints.map((p) => (
            <circle
              key={`s-${p.id}`}
              cx={xOf(p.createdAt)}
              cy={yOf(p.value)}
              r="4.5"
              className="fill-indigo-600 stroke-white"
              strokeWidth="1.5"
            >
              <title>
                {p.label} • Venda
                {p.platformName ? ` (${p.platformName})` : ""}:{" "}
                {formatBrl(p.value)}
              </title>
            </circle>
          ))}
        </svg>
      </div>
    </div>
  );
}

export function PriceHistoryClient({
  initialEntries,
  products,
  platforms,
  initialProductId,
  initialTableReady,
}: PriceHistoryClientProps) {
  const toast = useToast();
  const [entries, setEntries] = useState<PriceCostHistoryDTO[]>(initialEntries);
  const [tableReady, setTableReady] = useState<boolean>(initialTableReady);
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialProductId ? String(initialProductId) : ""
  );
  const [selectedPlatformId, setSelectedPlatformId] = useState<string>("");
  const [eventType, setEventType] = useState<string>("all");
  const [days, setDays] = useState<string>("90");
  const [loading, setLoading] = useState(false);

  const summary = useMemo(() => buildPriceHistorySummary(entries), [entries]);
  const chartPoints = useMemo(
    () => buildPriceHistoryChartPoints(entries),
    [entries]
  );

  async function applyFilters(overrides?: {
    productId?: string;
    platformId?: string;
    eventType?: string;
    days?: string;
  }) {
    const pid = overrides?.productId ?? selectedProductId;
    const plId = overrides?.platformId ?? selectedPlatformId;
    const et = overrides?.eventType ?? eventType;
    const d = overrides?.days ?? days;

    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (pid) qs.set("productId", pid);
      if (plId) qs.set("platformId", plId);
      if (et !== "all") qs.set("eventType", et);
      qs.set("days", d);

      const res = await fetch(`/api/history?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setEntries(data.entries ?? []);
        if (typeof data.tableReady === "boolean") {
          setTableReady(data.tableReady);
        }
      } else {
        toast.error("Não foi possível atualizar o histórico.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <History className="h-6 w-6 text-indigo-600" aria-hidden="true" />
            <span>Histórico de Custos e Preços</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Linha do tempo automática de reajustes de custo, condições
            comerciais e alterações de preço de venda por SKU.
          </p>
        </div>

        <IconHintButton
          onClick={() => applyFilters()}
          disabled={loading}
          hint={loading ? "Atualizando histórico..." : "Atualizar histórico"}
          icon={
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          }
          variant="indigo"
          hintAlign="right"
        />
      </div>

      {!tableReady ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <span>
            A tabela <code>PriceCostHistory</code> ainda não está disponível
            neste banco. Execute <code>npx prisma migrate deploy</code> para
            habilitar o registro automático de histórico.
          </span>
        </div>
      ) : null}

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Registros no período
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
            {summary.totalEvents}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-xs">
          <p className="text-xs font-medium text-rose-800">Altas de custo</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-rose-900">
            {summary.costIncreases}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <p className="text-xs font-medium text-emerald-800">
            Quedas de custo
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-900">
            {summary.costDecreases}
          </p>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 shadow-xs">
          <p className="text-xs font-medium text-indigo-800">
            Alterações de venda
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-indigo-900">
            {summary.priceChanges}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="hist-product"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
          >
            Produto / SKU
          </label>
          <select
            id="hist-product"
            value={selectedProductId}
            onChange={(e) => {
              const v = e.target.value;
              setSelectedProductId(v);
              applyFilters({ productId: v });
            }}
            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">Todos os SKUs</option>
            {products.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="hist-platform"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
          >
            Plataforma
          </label>
          <select
            id="hist-platform"
            value={selectedPlatformId}
            onChange={(e) => {
              const v = e.target.value;
              setSelectedPlatformId(v);
              applyFilters({ platformId: v });
            }}
            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-800"
          >
            <option value="">Todas as plataformas</option>
            {platforms.map((pl) => (
              <option key={pl.id} value={String(pl.id)}>
                {pl.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="hist-event"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
          >
            Tipo de Evento
          </label>
          <select
            id="hist-event"
            value={eventType}
            onChange={(e) => {
              const v = e.target.value;
              setEventType(v);
              applyFilters({ eventType: v });
            }}
            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-800"
          >
            <option value="all">Todos os eventos</option>
            <option value="cost_base">Custo Base</option>
            <option value="negotiation">Condição Comercial</option>
            <option value="sale_price">Preço de Venda</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="hist-days"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
          >
            Período
          </label>
          <select
            id="hist-days"
            value={days}
            onChange={(e) => {
              const v = e.target.value;
              setDays(v);
              applyFilters({ days: v });
            }}
            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-800"
          >
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
            <option value="180">Últimos 180 dias</option>
            <option value="365">Último ano</option>
            <option value="all">Todo o histórico</option>
          </select>
        </div>
      </div>

      {/* Gráfico SVG quando há SKU selecionado e 2+ pontos */}
      {selectedProductId &&
      chartPoints.costPoints.length + chartPoints.salePoints.length >= 2 ? (
        <EvolutionSvgChart
          costPoints={chartPoints.costPoints}
          salePoints={chartPoints.salePoints}
        />
      ) : null}

      {/* Linha do Tempo */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {entries.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            Nenhum registro de alteração encontrado para os filtros aplicados.
            As próximas mudanças de custo, condições comerciais e preços na
            Calculadora aparecerão aqui automaticamente.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Data / Hora</th>
                  <th className="px-4 py-3">SKU / Produto</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Plataforma</th>
                  <th className="px-4 py-3 text-right">De → Para</th>
                  <th className="px-4 py-3 text-right">Variação</th>
                  <th className="px-4 py-3">Origem / Usuário</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const isCost = entry.eventType !== "sale_price";
                  const delta = entry.deltaValue ?? 0;
                  const deltaColor =
                    delta === 0
                      ? "text-slate-500"
                      : isCost
                        ? delta > 0
                          ? "text-rose-600"
                          : "text-emerald-700"
                        : delta > 0
                          ? "text-emerald-700"
                          : "text-rose-600";

                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatDateTimePtBr(entry.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono font-bold text-indigo-700">
                          {entry.sku}
                        </p>
                        <p className="max-w-xs truncate text-slate-600">
                          {entry.productName}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${eventBadgeClasses(entry.eventType)}`}
                        >
                          {PRICE_HISTORY_EVENT_LABELS[entry.eventType]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {entry.platformName ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor:
                                  entry.platformColor ?? "#4f46e5",
                              }}
                            />
                            {entry.platformName}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                        {entry.previousValue !== null
                          ? `${formatBrl(entry.previousValue)} → `
                          : ""}
                        <strong className="text-slate-900">
                          {formatBrl(entry.newValue)}
                        </strong>
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums ${deltaColor}`}
                      >
                        {entry.deltaValue === null ? (
                          <span className="inline-flex items-center gap-0.5 text-slate-400">
                            <Minus className="h-3 w-3" /> Inicial
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5">
                            {delta > 0 ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : delta < 0 ? (
                              <ArrowDownRight className="h-3.5 w-3.5" />
                            ) : null}
                            {delta > 0 ? "+" : ""}
                            {formatBrl(delta)}
                            {entry.deltaPercent !== null
                              ? ` (${entry.deltaPercent > 0 ? "+" : ""}${entry.deltaPercent.toFixed(1)}%)`
                              : ""}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <p className="font-medium text-slate-800">
                          {PRICE_HISTORY_SOURCE_LABELS[entry.source] ??
                            entry.source}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {entry.userName ?? "Sistema"}
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
