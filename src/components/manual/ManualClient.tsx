"use client";

import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  HelpCircle,
  Lightbulb,
  Lock,
  Printer,
  Rocket,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  filterManualFaqs,
  filterManualSections,
  MANUAL_CATEGORIES,
  MANUAL_FAQS,
  MANUAL_QUICK_SEARCH_TAGS,
  MANUAL_QUICK_START_STEPS,
  MANUAL_SECTIONS,
  type ManualCategoryId,
  type ManualFeatureFlag,
} from "@/lib/manual-content";
import { hasPermission } from "@/lib/permissions";

interface ManualClientProps {
  companyName: string;
  userPermissions: string[];
  enableInventoryManagement: boolean;
  enableAiCopilot: boolean;
  enableMarketplaceIntegrations: boolean;
}

export function ManualClient({
  companyName,
  userPermissions,
  enableInventoryManagement,
  enableAiCopilot,
  enableMarketplaceIntegrations,
}: ManualClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    ManualCategoryId | "all"
  >("all");
  const [showQuickStart, setShowQuickStart] = useState(true);
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({
    "faq-margem-markup": true,
    "faq-degraus-lucro": true,
  });

  function isFeatureEnabled(flag?: ManualFeatureFlag): boolean {
    if (!flag) return true;
    if (flag === "inventory") return enableInventoryManagement;
    if (flag === "ai") return enableAiCopilot;
    if (flag === "integrations") return enableMarketplaceIntegrations;
    return true;
  }

  const categoryLabelMap = useMemo(
    () => new Map(MANUAL_CATEGORIES.map((c) => [c.id, c.label])),
    []
  );

  const filteredSections = useMemo(
    () =>
      filterManualSections(MANUAL_SECTIONS, {
        query: searchQuery,
        categoryId: selectedCategory,
      }),
    [searchQuery, selectedCategory]
  );

  const filteredFaqs = useMemo(
    () => filterManualFaqs(MANUAL_FAQS, searchQuery),
    [searchQuery]
  );

  const groupedIndex = useMemo(() => {
    return MANUAL_CATEGORIES.map((cat) => ({
      ...cat,
      items: filteredSections.filter((s) => s.categoryId === cat.id),
    })).filter((group) => group.items.length > 0);
  }, [filteredSections]);

  function toggleFaq(id: string) {
    setOpenFaqIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }

  function clearFilters() {
    setSearchQuery("");
    setSelectedCategory("all");
  }

  const hasActiveFilter =
    searchQuery.trim().length > 0 || selectedCategory !== "all";

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Busca */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-900">
              <BookOpen className="h-6 w-6 text-indigo-600" aria-hidden="true" />
              <span>Manual de Uso — {companyName}</span>
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Guia prático passo a passo de cada ferramenta do sistema:
              precificação, taxas variáveis, frete cubado, kits, estoque, QR
              Code mobile, integração Mercado Livre e Copiloto IA.
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 print:hidden"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Imprimir / PDF</span>
          </button>
        </div>

        {/* Barra de busca */}
        <div className="mt-5 space-y-3 print:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar ferramenta, regra ou dúvida (ex.: Shopee, markup, QR Code, frete cubado)..."
              aria-label="Buscar no manual"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50/70 pr-10 pl-10 text-sm text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpar busca"
                className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Buscas rápidas */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Atalhos:
            </span>
            {MANUAL_QUICK_SEARCH_TAGS.map((tag) => {
              const isActive =
                searchQuery.trim().toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSearchQuery(isActive ? "" : tag)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    isActive
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          {/* Filtro por categoria */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`min-h-9 rounded-xl px-3 text-xs font-semibold transition ${
                selectedCategory === "all"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Todas ({MANUAL_SECTIONS.length})
            </button>
            {MANUAL_CATEGORIES.map((category) => {
              const count = MANUAL_SECTIONS.filter(
                (s) => s.categoryId === category.id
              ).length;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setSelectedCategory(category.id)}
                  className={`min-h-9 rounded-xl px-3 text-xs font-semibold transition ${
                    selectedCategory === category.id
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {category.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Primeiros Passos */}
      {!hasActiveFilter ? (
        <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 p-5 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Rocket className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Primeiros Passos — Comece em 5 Etapas
                </h2>
                <p className="text-xs text-slate-600">
                  Ordem recomendada para deixar sua operação pronta para calcular
                  margens reais.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowQuickStart((prev) => !prev)}
              className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 print:hidden"
            >
              {showQuickStart ? "Ocultar" : "Mostrar"}
            </button>
          </div>

          {showQuickStart ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {MANUAL_QUICK_START_STEPS.map((step) => {
                const canOpen = step.requiredPermissions.every((perm) =>
                  hasPermission(userPermissions, perm)
                );
                return (
                  <div
                    key={step.stepNumber}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                  >
                    <div>
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                        {step.stepNumber}
                      </span>
                      <h3 className="mt-2 text-xs font-bold text-slate-900">
                        {step.title}
                      </h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                        {step.description}
                      </p>
                    </div>
                    {canOpen ? (
                      <Link
                        href={step.href}
                        className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline print:hidden"
                      >
                        <span>{step.actionLabel}</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Conteúdo Principal: Índice Sticky + Guias */}
      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        {/* Índice lateral */}
        <aside className="hidden lg:block print:hidden">
          <div className="sticky top-20 max-h-[calc(100vh-6rem)] space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Índice do Manual
            </p>
            {groupedIndex.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum guia para o filtro atual.
              </p>
            ) : (
              <nav aria-label="Índice do manual" className="space-y-4">
                {groupedIndex.map((group) => (
                  <div key={group.id}>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      {group.label}
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {group.items.map((item) => (
                        <li key={item.id}>
                          <a
                            href={`#secao-${item.id}`}
                            className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            <span className="truncate">{item.title}</span>
                            {item.badge ? (
                              <span
                                className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold ${
                                  item.badge === "IA"
                                    ? "bg-indigo-100 text-indigo-700"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {item.badge}
                              </span>
                            ) : null}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <div className="border-t border-slate-100 pt-3">
                  <a
                    href="#faq-glossario"
                    className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Perguntas Frequentes</span>
                  </a>
                </div>
              </nav>
            )}
          </div>
        </aside>

        {/* Cards das ferramentas */}
        <div className="space-y-5">
          {filteredSections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">
                Nenhuma ferramenta encontrada para &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Tente buscar por palavras mais simples como &ldquo;Shopee&rdquo;,
                &ldquo;frete&rdquo;, &ldquo;kit&rdquo; ou &ldquo;QR Code&rdquo;.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 inline-flex min-h-9 items-center rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            filteredSections.map((section) => {
              const featureOn = isFeatureEnabled(section.featureFlag);
              const hasAccess = section.requiredPermissions.every((perm) =>
                hasPermission(userPermissions, perm)
              );

              return (
                <article
                  key={section.id}
                  id={`secao-${section.id}`}
                  className="scroll-mt-24 break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          {categoryLabelMap.get(section.categoryId)}
                        </span>
                        {section.badge ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              section.badge === "IA"
                                ? "bg-indigo-100 text-indigo-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {section.badge === "IA" ? (
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                            ) : null}
                            {section.badge}
                          </span>
                        ) : null}
                        <span className="font-mono text-[11px] text-slate-400">
                          {section.route}
                        </span>
                      </div>

                      <h2 className="mt-2 text-lg font-bold text-slate-900">
                        {section.title}
                      </h2>
                      <p className="mt-1 text-sm text-slate-600">
                        {section.shortSummary}
                      </p>
                    </div>

                    <div className="shrink-0 print:hidden">
                      {!featureOn ? (
                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-500">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Módulo desativado nos Parâmetros
                        </span>
                      ) : !hasAccess ? (
                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-500">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Acesso restrito ao seu perfil
                        </span>
                      ) : (
                        <Link
                          href={section.route}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                        >
                          <span>Abrir ferramenta</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Quando usar */}
                  <div className="mt-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Quando usar
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700">
                      {section.whenToUse}
                    </p>
                  </div>

                  {/* Passo a passo */}
                  <div className="mt-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Passo a passo
                    </h3>
                    <ol className="mt-2 space-y-2">
                      {section.steps.map((step, index) => (
                        <li
                          key={`${section.id}-step-${index}`}
                          className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                        >
                          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11px] font-bold text-indigo-700">
                            {index + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Fórmulas ou regras */}
                  {section.formulasOrRules &&
                  section.formulasOrRules.length > 0 ? (
                    <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-800">
                        Fórmulas e regras importantes
                      </h3>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {section.formulasOrRules.map((item) => (
                          <div
                            key={`${section.id}-${item.label}`}
                            className="rounded-lg border border-indigo-100 bg-white px-3 py-2"
                          >
                            <p className="text-xs font-bold text-slate-900">
                              {item.label}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                              {item.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Dicas práticas */}
                  {section.tips.length > 0 ? (
                    <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5">
                      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                        <Lightbulb
                          className="h-3.5 w-3.5 text-amber-600"
                          aria-hidden="true"
                        />
                        <span>Dicas práticas</span>
                      </h3>
                      <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-amber-950">
                        {section.tips.map((tip, idx) => (
                          <li key={`${section.id}-tip-${idx}`}>• {tip}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </article>
              );
            })
          )}

          {/* FAQ & Glossário */}
          <section
            id="faq-glossario"
            className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <HelpCircle
                className="h-5 w-5 text-indigo-600"
                aria-hidden="true"
              />
              <span>Perguntas Frequentes &amp; Glossário</span>
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Respostas rápidas para as dúvidas mais comuns sobre cálculos e
              fluxos do dia a dia.
            </p>

            {filteredFaqs.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                Nenhuma pergunta encontrada para &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {filteredFaqs.map((faq) => {
                  const isOpen = Boolean(openFaqIds[faq.id]) || Boolean(searchQuery.trim());
                  return (
                    <div
                      key={faq.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50"
                    >
                      <button
                        type="button"
                        onClick={() => toggleFaq(faq.id)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-900 transition hover:bg-slate-100/70"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen ? (
                        <div className="border-t border-slate-200/80 bg-white px-4 py-3 text-xs leading-relaxed text-slate-700">
                          <p>{faq.answer}</p>
                          {faq.relatedSectionId ? (
                            <a
                              href={`#secao-${faq.relatedSectionId}`}
                              className="mt-2 inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline print:hidden"
                            >
                              <span>Ver guia relacionado</span>
                              <ArrowRight
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
