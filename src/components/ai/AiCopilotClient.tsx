"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Calculator,
  CheckCircle2,
  Lightbulb,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import type {
  AiDiagnosticFinding,
  DeterministicDiagnosticsResult,
} from "@/lib/ai-diagnostics";
import {
  summarizePriceCliffOpportunities,
  type PriceCliffDirection,
  type PriceCliffOpportunity,
} from "@/lib/price-cliff-optimizer";

interface AiCopilotClientProps {
  aiConfigured: boolean;
  providerLabel: string;
  aiModel: string;
  enableInventoryManagement: boolean;
  initialTab?: AiTab;
  initialDiagnostics: DeterministicDiagnosticsResult;
  initialPriceCliffOpportunities?: PriceCliffOpportunity[];
  canUseChat?: boolean;
  canUseOptimizer?: boolean;
}

type AiTab = "chat" | "diagnostico" | "otimizador";

const STARTER_PROMPTS = [
  "Quais SKUs estão com prejuízo ou margem crítica hoje?",
  "Resuma a rentabilidade por plataforma e onde focar primeiro.",
  "Quais produtos compensam vender mais barato ou mais caro por degrau de taxa/frete?",
  "Quais produtos estão acima do preço do concorrente?",
];

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatPercent(value: number): string {
  return `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function severityStyles(severity: AiDiagnosticFinding["severity"]) {
  if (severity === "critical") {
    return {
      border: "border-rose-200 bg-rose-50/70",
      badge: "bg-rose-100 text-rose-800",
      label: "Crítico",
      icon: <AlertCircle className="h-4 w-4 text-rose-600" aria-hidden="true" />,
    };
  }
  if (severity === "warning") {
    return {
      border: "border-amber-200 bg-amber-50/70",
      badge: "bg-amber-100 text-amber-800",
      label: "Atenção",
      icon: (
        <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
      ),
    };
  }
  return {
    border: "border-indigo-200 bg-indigo-50/60",
    badge: "bg-indigo-100 text-indigo-800",
    label: "Oportunidade",
    icon: (
      <Lightbulb className="h-4 w-4 text-indigo-600" aria-hidden="true" />
    ),
  };
}

export function AiCopilotClient({
  aiConfigured,
  providerLabel,
  aiModel,
  enableInventoryManagement,
  initialTab = "chat",
  initialDiagnostics,
  initialPriceCliffOpportunities = [],
  canUseChat = true,
  canUseOptimizer = true,
}: AiCopilotClientProps) {
  const [prevInitialTab, setPrevInitialTab] = useState<AiTab>(initialTab);
  const [activeTab, setActiveTab] = useState<AiTab>(initialTab);
  if (prevInitialTab !== initialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(initialTab);
  }
  const [input, setInput] = useState("");
  const [diagnostics, setDiagnostics] =
    useState<DeterministicDiagnosticsResult>(initialDiagnostics);
  const [opportunities, setOpportunities] = useState<PriceCliffOpportunity[]>(
    initialPriceCliffOpportunities
  );
  const [directionFilter, setDirectionFilter] = useState<
    "all" | PriceCliffDirection
  >("all");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [narrative, setNarrative] = useState<string>(
    initialDiagnostics.summaryText
  );
  const [insightMode, setInsightMode] = useState<"ai" | "deterministic">(
    "deterministic"
  );
  const [loadingInsights, setLoadingInsights] = useState(false);

  const cliffSummary = useMemo(
    () => summarizePriceCliffOpportunities(opportunities),
    [opportunities]
  );

  const availablePlatforms = useMemo(() => {
    const map = new Map<string, string>();
    for (const opp of opportunities) {
      if (!map.has(opp.platformName)) {
        map.set(opp.platformName, opp.platformColor);
      }
    }
    return Array.from(map.entries()).map(([name, color]) => ({ name, color }));
  }, [opportunities]);

  const filteredOpportunities = useMemo(() => {
    return opportunities.filter((opp) => {
      if (directionFilter !== "all" && opp.direction !== directionFilter) {
        return false;
      }
      if (platformFilter !== "all" && opp.platformName !== platformFilter) {
        return false;
      }
      return true;
    });
  }, [opportunities, directionFilter, platformFilter]);

  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/ai/chat" }),
    []
  );

  const { messages, sendMessage, status, stop, error } = useChat({
    transport,
  });

  const isBusy = status === "submitted" || status === "streaming";

  function handleSendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isBusy || !aiConfigured) return;
    sendMessage({ text: trimmed });
    setInput("");
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    handleSendPrompt(input);
  }

  async function handleRunInsights() {
    setLoadingInsights(true);
    try {
      const response = await fetch("/api/ai/insights", {
        method: "POST",
      });
      const data = await response.json();
      if (response.ok && data.diagnostics) {
        setDiagnostics(data.diagnostics);
        if (Array.isArray(data.priceCliffOpportunities)) {
          setOpportunities(data.priceCliffOpportunities);
        }
        setNarrative(data.executiveNarrative ?? data.diagnostics.summaryText);
        setInsightMode(data.mode === "ai" ? "ai" : "deterministic");
      }
    } finally {
      setLoadingInsights(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Bot className="h-6 w-6 text-indigo-600" aria-hidden="true" />
            <span>Copiloto IA &amp; Diagnóstico Inteligente</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Converse com seus dados reais de precificação, taxas variáveis
            {enableInventoryManagement ? " e estoque" : ""} ou gere um plano de
            ação automático.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
            Modelo:{" "}
            <span className="font-mono font-semibold text-indigo-700">
              {aiModel}
            </span>
          </span>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              aiConfigured
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {providerLabel}
          </span>
        </div>
      </div>

      {/* Abas */}
      <div className="flex flex-wrap gap-2">
        {canUseChat ? (
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              activeTab === "chat"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
            <span>Chat Copiloto</span>
          </button>
        ) : null}

        {canUseChat ? (
          <button
            type="button"
            onClick={() => setActiveTab("diagnostico")}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              activeTab === "diagnostico"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>
              Diagnóstico Inteligente ({diagnostics.findings.length})
            </span>
          </button>
        ) : null}

        {canUseOptimizer ? (
          <button
            type="button"
            onClick={() => setActiveTab("otimizador")}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              activeTab === "otimizador"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <ArrowDownUp className="h-4 w-4" aria-hidden="true" />
            <span>Otimizador de Degraus</span>
            {opportunities.length > 0 ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  activeTab === "otimizador"
                    ? "bg-white/20 text-white"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {opportunities.length}
              </span>
            ) : (
              <span
                className={`text-xs font-medium ${
                  activeTab === "otimizador" ? "text-white/80" : "text-slate-400"
                }`}
              >
                (0)
              </span>
            )}
          </button>
        ) : null}
      </div>

      {activeTab === "chat" ? (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          {!aiConfigured ? (
            <div className="border-b border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-semibold">
                Provedor de IA ainda não configurado neste ambiente
              </p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900">
                Para habilitar o chat gratuito com o Google Gemini (sem cartão),
                gere uma chave em{" "}
                <span className="font-semibold">aistudio.google.com/apikey</span>{" "}
                e adicione{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                  GOOGLE_GENERATIVE_AI_API_KEY
                </code>{" "}
                nas variáveis de ambiente da Vercel (ou use{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                  AI_GATEWAY_API_KEY
                </code>
                ). Enquanto isso, a aba{" "}
                <strong>Diagnóstico Inteligente</strong> já funciona 100% sobre
                seus dados reais!
              </p>
            </div>
          ) : null}

          <div className="flex h-[480px] flex-col justify-between">
            {/* Histórico de mensagens */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                    <Sparkles className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h2 className="mt-3 text-base font-semibold text-slate-900">
                    Pergunte qualquer coisa sobre suas margens e canais
                  </h2>
                  <p className="mt-1 max-w-md text-xs text-slate-500">
                    O Copiloto consulta seu catálogo, tabelas de frete/taxas
                    {enableInventoryManagement ? " e saldos de estoque" : ""}{" "}
                    usando funções exatas de cálculo (zero estimativa no chute).
                  </p>
                  <div className="mt-5 grid max-w-2xl gap-2 sm:grid-cols-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={!aiConfigured || isBusy}
                        onClick={() => handleSendPrompt(prompt)}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/70 disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        message.role === "user"
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-900"
                      }`}
                    >
                      {message.parts.map((part, idx) => {
                        if (part.type === "text") {
                          return (
                            <div
                              key={`${message.id}-${idx}`}
                              className="whitespace-pre-wrap"
                            >
                              {part.text}
                            </div>
                          );
                        }
                        if (
                          typeof part.type === "string" &&
                          part.type.startsWith("tool-")
                        ) {
                          return (
                            <div
                              key={`${message.id}-${idx}`}
                              className="my-1.5 inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200"
                            >
                              <Wrench className="h-3 w-3" aria-hidden="true" />
                              <span>
                                Consulta:{" "}
                                {part.type.replace(/^tool-/, "")}
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })}
                    </div>
                  </div>
                ))
              )}

              {error ? (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error.message || "Erro ao consultar o Copiloto IA."}
                </p>
              ) : null}
            </div>

            {/* Caixa de entrada */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 border-t border-slate-200 p-3.5"
            >
              <input
                type="text"
                value={input}
                disabled={!aiConfigured || isBusy}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  aiConfigured
                    ? "Ex.: Simule SKU-001 na Shopee buscando 22% de margem líquida..."
                    : "Configure GOOGLE_GENERATIVE_AI_API_KEY ou AI_GATEWAY_API_KEY para ativar o chat..."
                }
                className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 disabled:bg-slate-100"
              />
              {isBusy ? (
                <button
                  type="button"
                  onClick={() => stop()}
                  aria-label="Parar resposta"
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  <Square className="h-4 w-4" aria-hidden="true" />
                  <span>Parar</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!aiConfigured || !input.trim()}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Enviar</span>
                </button>
              )}
            </form>
          </div>
        </div>
      ) : activeTab === "diagnostico" ? (
        <div className="space-y-4">
          {/* Card Score & Parecer Executivo */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
                  <span className="text-xl font-extrabold tabular-nums">
                    {diagnostics.score}
                  </span>
                  <span className="text-[10px] font-semibold uppercase">
                    / 100
                  </span>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Diagnóstico da Operação
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {insightMode === "ai"
                        ? "Resumo refinado por IA"
                        : "Análise Determinística em Tempo Real"}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                    {narrative}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={loadingInsights}
                onClick={handleRunInsights}
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingInsights ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {loadingInsights
                    ? "Analisando..."
                    : aiConfigured
                      ? "Atualizar com IA"
                      : "Reanalisar agora"}
                </span>
              </button>
            </div>
          </div>

          {/* Achados priorizados */}
          {diagnostics.findings.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-sm text-emerald-900">
              Excelente! Nenhum gargalo crítico de margem, concorrência ou
              condição vencida detectado neste momento.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {diagnostics.findings.map((finding) => {
                const st = severityStyles(finding.severity);
                return (
                  <div
                    key={finding.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 shadow-xs ${st.border}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st.badge}`}
                        >
                          {st.icon}
                          {st.label}
                        </span>
                        {finding.metricValue ? (
                          <span className="font-mono text-xs font-bold text-slate-800">
                            {finding.metricValue}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="mt-2.5 text-sm font-bold text-slate-900">
                        {finding.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700">
                        {finding.description}
                      </p>
                    </div>

                    <Link
                      href={finding.href}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                    >
                      <span>{finding.actionLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* KPIs do Otimizador */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">
                Oportunidades encontradas
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900">
                {cliffSummary.totalCount}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Faixas reais de taxas e frete
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
              <p className="text-xs font-medium text-emerald-800">
                Baixar preço e lucrar mais
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-900">
                {cliffSummary.lowerPriceCount}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                Mais conversão + maior lucro em R$
              </p>
            </div>

            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 shadow-xs">
              <p className="text-xs font-medium text-indigo-800">
                Subir para degrau melhor
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-indigo-900">
                {cliffSummary.raisePriceCount}
              </p>
              <p className="mt-0.5 text-[11px] text-indigo-700">
                Pequeno ajuste que reduz taxa/frete
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">
                Maior ganho unitário
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
                {cliffSummary.bestOpportunity
                  ? `+${formatBrl(cliffSummary.bestOpportunity.netProfitGain)}`
                  : "R$ 0,00"}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {cliffSummary.bestOpportunity
                  ? `${cliffSummary.bestOpportunity.sku} (${cliffSummary.bestOpportunity.platformName})`
                  : "Nenhum degrau pendente"}
              </p>
            </div>
          </div>

          {/* Barra de filtros */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "Todas" },
                  { id: "lower_price", label: "Baixar preço" },
                  { id: "raise_price", label: "Subir preço" },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setDirectionFilter(option.id)}
                  className={`inline-flex min-h-9 items-center rounded-xl px-3 text-xs font-semibold transition ${
                    directionFilter === option.id
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {option.label}
                </button>
              ))}

              {availablePlatforms.length > 1 ? (
                <select
                  aria-label="Filtrar por plataforma"
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                  className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  <option value="all">Todas as plataformas</option>
                  {availablePlatforms.map((plat) => (
                    <option key={plat.name} value={plat.name}>
                      {plat.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <button
              type="button"
              disabled={loadingInsights}
              onClick={handleRunInsights}
              className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingInsights ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{loadingInsights ? "Analisando..." : "Reanalisar agora"}</span>
            </button>
          </div>

          {/* Lista de oportunidades */}
          {opportunities.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-sm text-emerald-900">
              <CheckCircle2
                className="mx-auto h-7 w-7 text-emerald-600"
                aria-hidden="true"
              />
              <p className="mt-2 font-semibold">
                Nenhum preço atual está preso em degrau desfavorável!
              </p>
              <p className="mx-auto mt-1 max-w-lg text-xs text-emerald-800">
                O motor verificou automaticamente todas as fronteiras das tabelas
                de taxas (ex.: Shopee, TikTok Shop) e de frete (ex.: Mercado
                Livre) cadastradas no sistema.
              </p>
            </div>
          ) : filteredOpportunities.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-600">
              Nenhuma oportunidade encontrada para os filtros selecionados.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOpportunities.map((opp) => {
                const isLower = opp.direction === "lower_price";
                const triggerText =
                  opp.trigger === "both"
                    ? "Taxa + Frete"
                    : opp.trigger === "shipping_table"
                      ? "Frete"
                      : "Taxa";

                return (
                  <div
                    key={opp.id}
                    className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
                      isLower
                        ? "border-emerald-200 hover:border-emerald-300"
                        : "border-indigo-200 hover:border-indigo-300"
                    }`}
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      {/* Info do Produto e Plataforma */}
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              isLower
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-indigo-100 text-indigo-800"
                            }`}
                          >
                            {isLower ? (
                              <ArrowDownRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <ArrowUpRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            {isLower ? "Baixar preço" : "Subir preço"}
                          </span>

                          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: opp.platformColor }}
                              aria-hidden="true"
                            />
                            {opp.platformName}
                          </span>

                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                            {triggerText}
                          </span>

                          <span className="text-[11px] text-slate-500">
                            {opp.sourceLabel}
                          </span>
                        </div>

                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            <span className="font-mono text-indigo-700">
                              {opp.sku}
                            </span>{" "}
                            — {opp.productName}
                          </p>
                          {(opp.feeTableName || opp.shippingTableName) ? (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {[opp.feeTableName, opp.shippingTableName]
                                .filter(Boolean)
                                .join(" • ")}
                            </p>
                          ) : null}
                        </div>

                        <p className="text-xs leading-relaxed text-slate-700">
                          {opp.reason}
                        </p>
                        {opp.breakEvenAbovePrice !== null ? (
                          <p className="text-[11px] font-medium text-emerald-700">
                            Alternativa: subir para{" "}
                            <span className="font-mono font-bold">
                              {formatBrl(opp.breakEvenAbovePrice)}+
                            </span>{" "}
                            para atingir o mesmo lucro líquido.
                          </p>
                        ) : null}
                      </div>

                      {/* Comparativo numérico + ações */}
                      <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end xl:flex-row">
                        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs">
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              Preço venda
                            </p>
                            <p className="mt-0.5 font-mono font-semibold text-slate-700">
                              {formatBrl(opp.currentPrice)} →{" "}
                              <span className="text-slate-900">
                                {formatBrl(opp.suggestedPrice)}
                              </span>
                            </p>
                            <p
                              className={`text-[10px] font-semibold ${
                                opp.priceDelta < 0
                                  ? "text-emerald-700"
                                  : "text-indigo-700"
                              }`}
                            >
                              {opp.priceDelta > 0 ? "+" : ""}
                              {formatBrl(opp.priceDelta)}
                            </p>
                          </div>

                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              Lucro líquido
                            </p>
                            <p className="mt-0.5 font-mono font-semibold text-slate-700">
                              {formatBrl(opp.currentNetProfit)} →{" "}
                              <span className="text-emerald-700">
                                {formatBrl(opp.suggestedNetProfit)}
                              </span>
                            </p>
                            <p className="text-[10px] font-bold text-emerald-700">
                              +{formatBrl(opp.netProfitGain)}/un (
                              {formatPercent(opp.currentMarginPercent)} →{" "}
                              {formatPercent(opp.suggestedMarginPercent)})
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={opp.href}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            <Calculator
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Calculadora</span>
                          </Link>

                          {canUseChat && aiConfigured ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab("chat");
                                handleSendPrompt(
                                  `Explique e compare em detalhes o degrau de preço do SKU ${opp.sku} em ${opp.platformName}: vender a ${formatBrl(opp.currentPrice)} vs ${formatBrl(opp.suggestedPrice)}.`
                                );
                              }}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-semibold text-white transition hover:bg-indigo-700"
                            >
                              <MessageSquare
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Detalhar no Chat</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
