"use client";

import {
  AlertCircle,
  Bell,
  Bot,
  Box,
  Calculator,
  CheckCircle2,
  Link2,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { IconHintButton } from "@/components/ui/IconActionButton";
import { SaveButton } from "@/components/ui/SaveButton";
import {
  AI_MODEL_OPTIONS,
  DEFAULT_SYSTEM_PARAMETERS,
  PRICE_ROUNDING_OPTIONS,
  PRICING_MODE_OPTIONS,
  TAX_BASE_MODE_OPTIONS,
  type PriceRoundingMode,
  type PricingCalculationMode,
  type SystemParametersDTO,
  type TaxBaseMode,
} from "@/lib/system-parameters-shared";

interface SystemParametersClientProps {
  initialParameters: SystemParametersDTO;
  canEdit: boolean;
}

const DIVISOR_PRESETS = [
  { value: 6000, label: "6000 (Correios / ML)" },
  { value: 5000, label: "5000 (Aéreo Expresso)" },
  { value: 3333, label: "3333 (Rodoviário)" },
];

export function SystemParametersClient({
  initialParameters,
  canEdit,
}: SystemParametersClientProps) {
  const router = useRouter();
  const [form, setForm] = useState<SystemParametersDTO>(initialParameters);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const selectedRoundingExample =
    PRICE_ROUNDING_OPTIONS.find((o) => o.value === form.priceRoundingMode)
      ?.example ?? "R$ 84,37";

  function handleRestoreDefaults() {
    setForm({
      ...DEFAULT_SYSTEM_PARAMETERS,
      updatedAt: form.updatedAt,
    });
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canEdit || saving) return;

    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/settings/parameters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          useVolumetricWeight: form.useVolumetricWeight,
          volumetricDivisor: Number(form.volumetricDivisor) || 6000,
          defaultPricingMode: form.defaultPricingMode,
          defaultTaxRateOnCost: Number(form.defaultTaxRateOnCost) || 0,
          defaultTargetMargin: Number(form.defaultTargetMargin) || 0,
          defaultTargetMarkup: Number(form.defaultTargetMarkup) || 0,
          defaultTargetMarkupFactor:
            Number(form.defaultTargetMarkupFactor) || 1,
          priceRoundingMode: form.priceRoundingMode,
          lowMarginThreshold: Number(form.lowMarginThreshold) || 0,
          negotiationExpiryWarningDays:
            Number(form.negotiationExpiryWarningDays) || 7,
          defaultPageSize: Number(form.defaultPageSize) || 25,
          enableInventoryManagement: form.enableInventoryManagement,
          aiModel: form.aiModel,
          mlAutoSyncStock: form.mlAutoSyncStock,
          taxBaseMode: form.taxBaseMode,
          freeShippingMandatoryThreshold: Number.isFinite(
            Number(form.freeShippingMandatoryThreshold)
          )
            ? Number(form.freeShippingMandatoryThreshold)
            : 79,
          freeShippingMinCost: Number.isFinite(Number(form.freeShippingMinCost))
            ? Number(form.freeShippingMinCost)
            : 12.95,
          defaultPackagingCost: Number.isFinite(
            Number(form.defaultPackagingCost)
          )
            ? Number(form.defaultPackagingCost)
            : 0,
          blockNegativeMargin: form.blockNegativeMargin,
          allowNegativeStock: form.allowNegativeStock,
          defaultMinStock: Number.isFinite(Number(form.defaultMinStock))
            ? Math.max(0, Math.floor(Number(form.defaultMinStock)))
            : 0,
          defaultSafetyBuffer: Number.isFinite(Number(form.defaultSafetyBuffer))
            ? Math.max(0, Math.floor(Number(form.defaultSafetyBuffer)))
            : 0,
          autoUpdateCostWithCmp: form.autoUpdateCostWithCmp,
          mlMaxPriceDropPercent: Number.isFinite(
            Number(form.mlMaxPriceDropPercent)
          )
            ? Number(form.mlMaxPriceDropPercent)
            : 0,
          enableAiCopilot: form.enableAiCopilot,
          enableMarketplaceIntegrations: form.enableMarketplaceIntegrations,
          auditRetentionDays: Number(form.auditRetentionDays) || 180,
          sessionExpirationDays: Number(form.sessionExpirationDays) || 7,
          forceDefaultPasswordChange: form.forceDefaultPasswordChange,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(
          data.error ?? "Não foi possível salvar os parâmetros do sistema."
        );
        return;
      }

      setForm(data.parameters);
      setSuccessMessage(
        "Parâmetros atualizados! Calculadora, frete, matriz, relatórios e alertas já usam os novos padrões."
      );
      router.refresh();
    } catch {
      setErrorMessage("Erro de comunicação ao salvar os parâmetros.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Parâmetros de Operação e Precificação
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Defina regras globais de frete cubado, modo padrão de precificação
            (Margem ou Markup), arredondamento, alertas e paginação.
          </p>
        </div>

        {canEdit ? (
          <IconHintButton
            onClick={handleRestoreDefaults}
            hint="Restaurar valores padrão"
            icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
            variant="secondary"
            hintPosition="bottom"
            hintAlign="right"
          />
        ) : null}
      </div>

      {!canEdit ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Você possui acesso somente leitura. Para editar os parâmetros,
          solicite a permissão <strong>Editar Parâmetros do Sistema</strong>.
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{successMessage}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Card 1: Frete & Peso Cubado */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Truck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Frete & Peso Cubado
                </h2>
                <p className="text-xs text-slate-500">
                  Controla se o sistema considera as dimensões da embalagem no
                  cálculo das faixas de frete.
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                form.useVolumetricWeight
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              {form.useVolumetricWeight
                ? `Cubado ativo (÷ ${form.volumetricDivisor})`
                : "Somente peso real"}
            </span>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Usar peso cubado no cálculo de frete
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Quando ativo, utiliza{" "}
                    <code className="rounded bg-white px-1 py-0.5 text-[11px] font-semibold text-slate-800">
                      máx(peso real, cubado)
                    </code>
                    . Quando desativado, ignora as medidas e usa somente o peso
                    real do cadastro.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={form.useVolumetricWeight}
                  aria-label="Usar peso cubado no cálculo de frete"
                  disabled={!canEdit}
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      useVolumetricWeight: !prev.useVolumetricWeight,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                    form.useVolumetricWeight ? "bg-indigo-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      form.useVolumetricWeight
                        ? "translate-x-6"
                        : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-[11px] text-indigo-800">
                <strong>Exceção por tabela:</strong> cada tabela de frete
                também pode ser configurada individualmente como{" "}
                <em>Seguir padrão global</em>, <em>Forçar peso cubado</em> ou{" "}
                <em>Apenas peso real</em>.
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <label
                htmlFor="volumetricDivisor"
                className="block text-sm font-semibold text-slate-900"
              >
                Divisor padrão de cubagem
              </label>
              <p className="mt-0.5 text-xs text-slate-600">
                Fórmula: (Largura × Comprimento × Altura em cm) ÷ Divisor.
              </p>

              <input
                id="volumetricDivisor"
                type="number"
                min={100}
                max={100000}
                step={1}
                disabled={!canEdit}
                value={form.volumetricDivisor}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    volumetricDivisor: Number(e.target.value) || 6000,
                  }))
                }
                className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {DIVISOR_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    disabled={!canEdit}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        volumetricDivisor: preset.value,
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-60 ${
                      form.volumetricDivisor === preset.value
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="freeShippingMandatoryThreshold"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Limiar de Frete Grátis Obrigatório (R$)
              </label>
              <input
                id="freeShippingMandatoryThreshold"
                type="number"
                step="0.01"
                min={0}
                max={100000}
                disabled={!canEdit}
                value={form.freeShippingMandatoryThreshold}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    freeShippingMandatoryThreshold: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Padrão atual: R$ 79,00. Produtos a partir deste valor exigem
                frete grátis nas regras do canal.
              </p>
            </div>

            <div>
              <label
                htmlFor="freeShippingMinCost"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Tarifa Mínima de Frete Grátis Opcional (R$)
              </label>
              <input
                id="freeShippingMinCost"
                type="number"
                step="0.01"
                min={0}
                max={10000}
                disabled={!canEdit}
                value={form.freeShippingMinCost}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    freeShippingMinCost: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Padrão atual: R$ 12,95. Piso mínimo aplicado quando o frete
                grátis opcional está ativado abaixo do limiar.
              </p>
            </div>
          </div>
        </section>

        {/* Card 2: Precificação (Margem × Markup & Arredondamento) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Calculator className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Precificação (Margem × Markup) e Arredondamento
              </h2>
              <p className="text-xs text-slate-500">
                Escolha o método padrão usado ao abrir a Calculadora e o
                arredondamento automático ao sugerir preços.
              </p>
            </div>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Modo padrão ao abrir a Calculadora
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              {PRICING_MODE_OPTIONS.map((option) => {
                const selected = form.defaultPricingMode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={!canEdit}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        defaultPricingMode:
                          option.value as PricingCalculationMode,
                      }))
                    }
                    className={`rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {option.label}
                      </span>
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          selected ? "bg-indigo-600" : "bg-slate-200"
                        }`}
                      />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {option.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="defaultTaxRateOnCost"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Imposto sobre Custo (%)
              </label>
              <input
                id="defaultTaxRateOnCost"
                type="number"
                step="0.01"
                min={0}
                max={100}
                disabled={!canEdit}
                value={form.defaultTaxRateOnCost}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultTaxRateOnCost: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="defaultTargetMargin"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Margem Alvo Padrão (%)
              </label>
              <input
                id="defaultTargetMargin"
                type="number"
                step="0.01"
                min={-100}
                max={99.99}
                disabled={!canEdit}
                value={form.defaultTargetMargin}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultTargetMargin: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="defaultTargetMarkup"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Markup Líq. Padrão (%)
              </label>
              <input
                id="defaultTargetMarkup"
                type="number"
                step="0.01"
                min={-100}
                max={9999.99}
                disabled={!canEdit}
                value={form.defaultTargetMarkup}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultTargetMarkup: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="defaultTargetMarkupFactor"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Multiplicador Padrão (x)
              </label>
              <input
                id="defaultTargetMarkupFactor"
                type="number"
                step="0.01"
                min={0.01}
                max={999.99}
                disabled={!canEdit}
                value={form.defaultTargetMarkupFactor}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultTargetMarkupFactor: Number(e.target.value) || 1,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="priceRoundingMode"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Arredondamento de Sugestão
              </label>
              <select
                id="priceRoundingMode"
                disabled={!canEdit}
                value={form.priceRoundingMode}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    priceRoundingMode: e.target.value as PriceRoundingMode,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              >
                {PRICE_ROUNDING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Ex.: R$ 84,37 → <strong>{selectedRoundingExample}</strong>
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-3">
            <div>
              <label
                htmlFor="taxBaseMode"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Base de Cálculo do Imposto
              </label>
              <select
                id="taxBaseMode"
                disabled={!canEdit}
                value={form.taxBaseMode}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    taxBaseMode: e.target.value as TaxBaseMode,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              >
                {TAX_BASE_MODE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                {
                  TAX_BASE_MODE_OPTIONS.find(
                    (o) => o.value === form.taxBaseMode
                  )?.description
                }
              </p>
            </div>

            <div>
              <label
                htmlFor="defaultPackagingCost"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Custo Operacional / Embalagem Padrão (R$)
              </label>
              <input
                id="defaultPackagingCost"
                type="number"
                step="0.01"
                min={0}
                max={10000}
                disabled={!canEdit}
                value={form.defaultPackagingCost}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultPackagingCost: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Quando maior que zero, pré-ativa &ldquo;Outros acréscimos&rdquo;
                na Calculadora com este valor unitário (caixa, fita, etiqueta).
              </p>
            </div>

            <label
              htmlFor="blockNegativeMargin"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:bg-slate-100/70"
            >
              <input
                id="blockNegativeMargin"
                type="checkbox"
                disabled={!canEdit}
                checked={form.blockNegativeMargin}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    blockNegativeMargin: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="block text-xs font-semibold text-slate-900">
                  Travar margem negativa ou abaixo do mínimo
                </span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-600">
                  Impede salvar tabelas na Calculadora caso algum item esteja
                  com lucro líquido negativo ou margem inferior ao mínimo do SKU.
                </span>
              </div>
            </label>
          </div>
        </section>

        {/* Card 3: Alertas, Relatórios & Paginação */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Bell className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Alertas, Relatórios & Paginação
              </h2>
              <p className="text-xs text-slate-500">
                Limiares de risco para o sino de notificações, Matriz
                Comparativa, Relatórios do Gestor e listagens paginadas.
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="lowMarginThreshold"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Limite de Margem Baixa (%)
              </label>
              <input
                id="lowMarginThreshold"
                type="number"
                step="0.1"
                min={0}
                max={100}
                disabled={!canEdit}
                value={form.lowMarginThreshold}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    lowMarginThreshold: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Margens abaixo deste percentual ficam destacadas em amarelo.
              </p>
            </div>

            <div>
              <label
                htmlFor="negotiationExpiryWarningDays"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Aviso de Vencimento de Condições (dias)
              </label>
              <input
                id="negotiationExpiryWarningDays"
                type="number"
                min={1}
                max={180}
                step={1}
                disabled={!canEdit}
                value={form.negotiationExpiryWarningDays}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    negotiationExpiryWarningDays:
                      Number(e.target.value) || 7,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Quantos dias antes o sistema alerta no sino e nos relatórios.
              </p>
            </div>

            <div>
              <label
                htmlFor="defaultPageSize"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Itens por página padrão
              </label>
              <select
                id="defaultPageSize"
                disabled={!canEdit}
                value={form.defaultPageSize}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultPageSize: Number(e.target.value) || 25,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              >
                {[15, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size} itens por página
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-500">
                Aplicado em Produtos, Calculadora e Matriz Comparativa.
              </p>
            </div>
          </div>
        </section>

        {/* Seção 4: Módulos Operacionais, Estoque, IA e Mercado Livre */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Módulos Operacionais, Estoque, IA e Mercado Livre
              </h2>
              <p className="text-xs text-slate-500">
                Ative ou oculte módulos do menu e configure comportamentos de
                estoque, modelo de IA e trava de preços no Mercado Livre.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <label
              htmlFor="enableInventoryManagement"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:bg-slate-100/70"
            >
              <input
                id="enableInventoryManagement"
                type="checkbox"
                disabled={!canEdit}
                checked={form.enableInventoryManagement}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    enableInventoryManagement: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="block text-sm font-semibold text-slate-900">
                  Usar Gestão de Estoque
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                  Ativa depósitos, saldos, kits e Kardex. Desative se utilizar
                  um ERP externo.
                </span>
              </div>
            </label>

            <label
              htmlFor="enableAiCopilot"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:bg-slate-100/70"
            >
              <input
                id="enableAiCopilot"
                type="checkbox"
                disabled={!canEdit}
                checked={form.enableAiCopilot}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    enableAiCopilot: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="block text-sm font-semibold text-slate-900">
                  Ativar Copiloto de IA
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                  Exibe o Copiloto IA e diagnósticos automáticos na barra lateral
                  e API.
                </span>
              </div>
            </label>

            <label
              htmlFor="enableMarketplaceIntegrations"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:bg-slate-100/70"
            >
              <input
                id="enableMarketplaceIntegrations"
                type="checkbox"
                disabled={!canEdit}
                checked={form.enableMarketplaceIntegrations}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    enableMarketplaceIntegrations: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="block text-sm font-semibold text-slate-900">
                  Ativar Integração Mercado Livre
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                  Habilita o menu de Integrações, OAuth e publicação direta de
                  preços/saldos.
                </span>
              </div>
            </label>
          </div>

          <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <label
              htmlFor="allowNegativeStock"
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
            >
              <input
                id="allowNegativeStock"
                type="checkbox"
                disabled={!canEdit || !form.enableInventoryManagement}
                checked={
                  form.enableInventoryManagement
                    ? form.allowNegativeStock
                    : false
                }
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    allowNegativeStock: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 disabled:opacity-50"
              />
              <div>
                <span className="block text-xs font-semibold text-slate-900">
                  Permitir saldo negativo
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-600">
                  Permite registrar saídas antes da entrada da NF de compra.
                </span>
              </div>
            </label>

            <label
              htmlFor="autoUpdateCostWithCmp"
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
            >
              <input
                id="autoUpdateCostWithCmp"
                type="checkbox"
                disabled={!canEdit || !form.enableInventoryManagement}
                checked={
                  form.enableInventoryManagement
                    ? form.autoUpdateCostWithCmp
                    : false
                }
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    autoUpdateCostWithCmp: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 disabled:opacity-50"
              />
              <div>
                <span className="block text-xs font-semibold text-slate-900">
                  Atualizar Custo Base pelo CMP
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-600">
                  Atualiza o custo do produto nas entradas de compra e planilhas.
                </span>
              </div>
            </label>

            <div>
              <label
                htmlFor="defaultMinStock"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Estoque Mínimo Padrão
              </label>
              <input
                id="defaultMinStock"
                type="number"
                min={0}
                max={1000000}
                step={1}
                disabled={!canEdit || !form.enableInventoryManagement}
                value={form.defaultMinStock}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultMinStock: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Aplicado a saldos novos sem mínimo definido.
              </p>
            </div>

            <div>
              <label
                htmlFor="defaultSafetyBuffer"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Buffer de Segurança Padrão
              </label>
              <input
                id="defaultSafetyBuffer"
                type="number"
                min={0}
                max={1000000}
                step={1}
                disabled={!canEdit || !form.enableInventoryManagement}
                value={form.defaultSafetyBuffer}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultSafetyBuffer: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Unidades reservadas antes de enviar saldo aos canais.
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
            <label
              htmlFor="mlAutoSyncStock"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:bg-slate-100/70"
            >
              <input
                id="mlAutoSyncStock"
                type="checkbox"
                disabled={
                  !canEdit ||
                  !form.enableInventoryManagement ||
                  !form.enableMarketplaceIntegrations
                }
                checked={
                  form.enableInventoryManagement &&
                  form.enableMarketplaceIntegrations
                    ? form.mlAutoSyncStock
                    : false
                }
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    mlAutoSyncStock: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
              />
              <div>
                <span className="block text-sm font-semibold text-slate-900">
                  Incluir Estoque ao Publicar no Mercado Livre
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                  Pré-marca o envio da quantidade disponível (já descontando o
                  buffer de segurança) ao publicar preços no Mercado Livre.
                </span>
              </div>
            </label>

            <div>
              <label
                htmlFor="mlMaxPriceDropPercent"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Link2 className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                <span>
                  Trava de Queda Máxima de Preço no ML (%, 0 = desativado)
                </span>
              </label>
              <input
                id="mlMaxPriceDropPercent"
                type="number"
                step="0.5"
                min={0}
                max={100}
                disabled={!canEdit || !form.enableMarketplaceIntegrations}
                value={form.mlMaxPriceDropPercent}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    mlMaxPriceDropPercent: Number(e.target.value) || 0,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Ex.: 30% bloqueia envios em que o novo preço seja mais de 30%
                menor que o anúncio atual.
              </p>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="aiModel"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Bot className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                <span>Modelo de IA Padrão (Copiloto & Diagnósticos)</span>
              </label>
              <select
                id="aiModel"
                disabled={!canEdit || !form.enableAiCopilot}
                value={form.aiModel}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, aiModel: e.target.value }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              >
                {AI_MODEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — {opt.description}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Seção 5: Segurança & Manutenção */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Segurança & Manutenção
              </h2>
              <p className="text-xs text-slate-500">
                Controle expiração de sessões, retenção de logs de auditoria e
                política de senha padrão no primeiro acesso.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label
                htmlFor="auditRetentionDays"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Retenção de Logs de Auditoria (dias)
              </label>
              <input
                id="auditRetentionDays"
                type="number"
                min={30}
                max={3650}
                step={1}
                disabled={!canEdit}
                value={form.auditRetentionDays}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    auditRetentionDays: Number(e.target.value) || 180,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Padrão: 180 dias (mín. 30, máx. 3650). Usado na rotina de
                limpeza diária/manual.
              </p>
            </div>

            <div>
              <label
                htmlFor="sessionExpirationDays"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Duração da Sessão (dias)
              </label>
              <input
                id="sessionExpirationDays"
                type="number"
                min={1}
                max={90}
                step={1}
                disabled={!canEdit}
                value={form.sessionExpirationDays}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    sessionExpirationDays: Number(e.target.value) || 7,
                  }))
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Padrão: 7 dias (1 a 90 dias). Válido para os próximos logins
                realizados.
              </p>
            </div>

            <label
              htmlFor="forceDefaultPasswordChange"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:bg-slate-100/70"
            >
              <input
                id="forceDefaultPasswordChange"
                type="checkbox"
                disabled={!canEdit}
                checked={form.forceDefaultPasswordChange}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    forceDefaultPasswordChange: e.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <span className="block text-xs font-semibold text-slate-900">
                  Obrigar troca da senha padrão
                </span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-600">
                  Bloqueia o acesso aos demais módulos até que usuários com
                  senha padrão definam uma senha pessoal.
                </span>
              </div>
            </label>
          </div>
        </section>

        {canEdit ? (
          <div className="flex items-center justify-end gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Alterações entram em vigor imediatamente após salvar
            </span>
            <SaveButton
              type="submit"
              loading={saving}
              label="Salvar parâmetros do sistema"
            />
          </div>
        ) : null}
      </form>
    </div>
  );
}
