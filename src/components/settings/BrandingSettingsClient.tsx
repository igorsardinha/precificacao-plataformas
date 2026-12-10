"use client";

import {
  Calculator,
  CheckCircle2,
  ImagePlus,
  Palette,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { SaveButton } from "@/components/ui/SaveButton";
import {
  BRANDING_PRESETS,
  DEFAULT_BRANDING,
  type BrandingPreset,
  type BrandingSettingsDTO,
} from "@/lib/branding";

const MAX_LOGO_BYTES = 500 * 1024; // 500 KB

interface BrandingSettingsClientProps {
  initialBranding: BrandingSettingsDTO;
  canEdit: boolean;
}

function ColorField({
  id,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-semibold text-slate-700"
      >
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#4f46e5"}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="h-10 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <input
          type="text"
          aria-label={`${label} (hexadecimal)`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          maxLength={7}
          placeholder="#4f46e5"
          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 uppercase focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
        />
      </div>
    </div>
  );
}

export function BrandingSettingsClient({
  initialBranding,
  canEdit,
}: BrandingSettingsClientProps) {
  const router = useRouter();
  const [form, setForm] = useState<BrandingSettingsDTO>(initialBranding);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function applyPreset(preset: BrandingPreset) {
    setForm((prev) => ({
      ...prev,
      primaryColor: preset.primaryColor,
      sidebarBgColor: preset.sidebarBgColor,
      sidebarTextColor: preset.sidebarTextColor,
      accentColor: preset.accentColor,
      loginBgFrom: preset.loginBgFrom,
      loginBgTo: preset.loginBgTo,
    }));
    setSuccessMessage(null);
    setErrorMessage(null);
  }

  function handleRestoreDefaults() {
    setForm({
      ...DEFAULT_BRANDING,
      updatedAt: form.updatedAt,
    });
    setSuccessMessage(null);
    setErrorMessage(null);
  }

  function handleLogoUpload(event: ChangeEvent<HTMLInputElement>) {
    setErrorMessage(null);
    setSuccessMessage(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_LOGO_BYTES) {
      setErrorMessage(
        "A imagem escolhida ultrapassa 500 KB. Envie uma logomarca menor (PNG, JPG, WebP ou SVG)."
      );
      event.target.value = "";
      return;
    }

    const allowedTypes = new Set([
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/webp",
      "image/svg+xml",
      "image/gif",
    ]);
    if (!allowedTypes.has(file.type)) {
      setErrorMessage(
        "Formato não suportado. Envie uma imagem PNG, JPG, WebP, GIF ou SVG."
      );
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({
          ...prev,
          logoDataUrl: reader.result as string,
        }));
      }
    };
    reader.onerror = () => {
      setErrorMessage("Não foi possível ler o arquivo da logomarca.");
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;

    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/settings/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: form.companyName.trim(),
          companySubtitle: form.companySubtitle.trim(),
          headerTitle: form.headerTitle.trim(),
          logoDataUrl: form.logoDataUrl,
          primaryColor: form.primaryColor.trim(),
          sidebarBgColor: form.sidebarBgColor.trim(),
          sidebarTextColor: form.sidebarTextColor.trim(),
          accentColor: form.accentColor.trim(),
          loginBgFrom: form.loginBgFrom.trim(),
          loginBgTo: form.loginBgTo.trim(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(
          data.error ?? "Não foi possível salvar a personalização."
        );
        return;
      }

      setForm(data.branding);
      setSuccessMessage(
        "Identidade visual atualizada! Todas as telas já refletem as novas configurações."
      );
      router.refresh();
    } catch {
      setErrorMessage("Erro de comunicação ao salvar a personalização.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Personalização da Empresa
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Customize nome da empresa, título do sistema, logomarca e paleta de
            cores aplicada ao painel, botões e tela de login.
          </p>
        </div>

        {canEdit ? (
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restaurar Padrão</span>
          </button>
        ) : null}
      </div>

      {!canEdit ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Você possui acesso somente leitura. Para editar a identidade visual,
          solicite a permissão <strong>Editar Personalização</strong>.
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Formulário */}
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2"
        >
          {/* Identidade */}
          <section className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Identidade da Empresa
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="brand-company-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Nome da Empresa{" "}
                  <span aria-hidden="true" className="text-red-600">
                    *
                  </span>
                </label>
                <input
                  id="brand-company-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  disabled={!canEdit}
                  value={form.companyName}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      companyName: e.target.value,
                    }))
                  }
                  placeholder="Ex: Minha Loja Oficial"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 disabled:bg-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="brand-company-subtitle"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Subtítulo (Menu e Login)
                </label>
                <input
                  id="brand-company-subtitle"
                  type="text"
                  maxLength={100}
                  disabled={!canEdit}
                  value={form.companySubtitle}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      companySubtitle: e.target.value,
                    }))
                  }
                  placeholder="Ex: Precificação & E-commerce"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 disabled:bg-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="brand-header-title"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Título do Cabeçalho e Navegador{" "}
                <span aria-hidden="true" className="text-red-600">
                  *
                </span>
              </label>
              <input
                id="brand-header-title"
                type="text"
                required
                minLength={2}
                maxLength={120}
                disabled={!canEdit}
                value={form.headerTitle}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    headerTitle: e.target.value,
                  }))
                }
                placeholder="Ex: Central de Precificação Multicanal"
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 disabled:bg-slate-100"
              />
            </div>
          </section>

          {/* Logomarca */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <h2 className="text-base font-semibold text-slate-900">
              Logomarca
            </h2>
            <p className="text-xs text-slate-500">
              Exibida no menu lateral, na tela de login e como ícone da aba do
              navegador (PNG, JPG, WebP ou SVG até 500 KB).
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                {form.logoDataUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.logoDataUrl}
                      alt="Prévia da logomarca"
                      className="h-full w-full object-contain"
                    />
                  </>
                ) : (
                  <Calculator
                    className="h-7 w-7 text-slate-400"
                    aria-hidden="true"
                  />
                )}
              </div>

              {canEdit ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100">
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {form.logoDataUrl
                        ? "Trocar Logomarca"
                        : "Enviar Logomarca"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>

                  {form.logoDataUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, logoDataUrl: null }))
                      }
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remover</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>

          {/* Temas Prontos */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Temas Prontos
              </h2>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {BRANDING_PRESETS.map((preset) => {
                const isSelected =
                  form.primaryColor.toLowerCase() ===
                    preset.primaryColor.toLowerCase() &&
                  form.sidebarBgColor.toLowerCase() ===
                    preset.sidebarBgColor.toLowerCase();

                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => applyPreset(preset)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50/70 text-slate-900"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex shrink-0 -space-x-1">
                      <span
                        className="h-4 w-4 rounded-full border border-white shadow-xs"
                        style={{ backgroundColor: preset.sidebarBgColor }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-white shadow-xs"
                        style={{ backgroundColor: preset.primaryColor }}
                      />
                    </span>
                    <span className="truncate">{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Paleta Personalizada */}
          <section className="space-y-4 border-t border-slate-200 pt-5">
            <h2 className="text-base font-semibold text-slate-900">
              Paleta de Cores Personalizada
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <ColorField
                id="color-primary"
                label="Cor Principal (Botões & Links)"
                value={form.primaryColor}
                disabled={!canEdit}
                onChange={(v) =>
                  setForm((prev) => ({ ...prev, primaryColor: v }))
                }
              />
              <ColorField
                id="color-sidebar-bg"
                label="Fundo do Menu Lateral"
                value={form.sidebarBgColor}
                disabled={!canEdit}
                onChange={(v) =>
                  setForm((prev) => ({ ...prev, sidebarBgColor: v }))
                }
              />
              <ColorField
                id="color-sidebar-text"
                label="Texto do Menu Lateral"
                value={form.sidebarTextColor}
                disabled={!canEdit}
                onChange={(v) =>
                  setForm((prev) => ({ ...prev, sidebarTextColor: v }))
                }
              />
              <ColorField
                id="color-accent"
                label="Cor de Destaque (Indicadores)"
                value={form.accentColor}
                disabled={!canEdit}
                onChange={(v) =>
                  setForm((prev) => ({ ...prev, accentColor: v }))
                }
              />
              <ColorField
                id="color-login-from"
                label="Fundo Login (Início Gradiente)"
                value={form.loginBgFrom}
                disabled={!canEdit}
                onChange={(v) =>
                  setForm((prev) => ({ ...prev, loginBgFrom: v }))
                }
              />
              <ColorField
                id="color-login-to"
                label="Fundo Login (Fim Gradiente)"
                value={form.loginBgTo}
                disabled={!canEdit}
                onChange={(v) => setForm((prev) => ({ ...prev, loginBgTo: v }))}
              />
            </div>
          </section>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {errorMessage}
            </p>
          ) : null}

          {successMessage ? (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{successMessage}</span>
            </p>
          ) : null}

          {canEdit ? (
            <div className="flex items-center justify-end border-t border-slate-200 pt-4">
              <SaveButton loading={saving} label="Salvar personalização" />
            </div>
          ) : null}
        </form>

        {/* Pré-visualização ao vivo */}
        <aside className="space-y-4">
          <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Pré-visualização ao Vivo
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Veja em tempo real como o sistema e a tela de login serão
              exibidos.
            </p>

            {/* Preview Painel */}
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 shadow-xs">
              <div className="flex h-48">
                {/* Mini Sidebar */}
                <div
                  className="flex w-40 shrink-0 flex-col justify-between p-3"
                  style={{
                    backgroundColor: form.sidebarBgColor,
                    color: form.sidebarTextColor,
                  }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-white/15 pb-2.5">
                      {form.logoDataUrl ? (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded bg-white p-0.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={form.logoDataUrl}
                            alt="Logo preview"
                            className="h-full w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-white"
                          style={{ backgroundColor: form.primaryColor }}
                        >
                          <Calculator className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-bold">
                          {form.companyName || "Empresa"}
                        </p>
                        <p className="truncate text-[9px] opacity-70">
                          {form.companySubtitle || "Subtítulo"}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div
                        className="rounded-lg px-2 py-1.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: form.primaryColor }}
                      >
                        Dashboard
                      </div>
                      <div className="rounded-lg px-2 py-1 text-[10px] opacity-75">
                        Calculadora
                      </div>
                      <div className="rounded-lg px-2 py-1 text-[10px] opacity-75">
                        Produtos
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mini Conteúdo */}
                <div className="flex flex-1 flex-col bg-slate-50">
                  <div className="border-b border-slate-200 bg-white px-3 py-2 text-[10px] font-medium text-slate-600">
                    <span className="block truncate">
                      {form.headerTitle || "Título do Sistema"}
                    </span>
                  </div>
                  <div className="space-y-2.5 p-3">
                    <div className="h-2.5 w-24 rounded bg-slate-200" />
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className="inline-flex rounded-lg px-2.5 py-1 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: form.primaryColor }}
                      >
                        Ação Principal
                      </span>
                      <span
                        className="inline-flex rounded-lg px-2.5 py-1 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: form.accentColor }}
                      >
                        Destaque
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Preview Tela de Login */}
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-semibold text-slate-600">
                Tela de Login
              </p>
              <div
                className="flex h-28 items-center justify-center rounded-xl p-4"
                style={{
                  background: `linear-gradient(135deg, ${form.loginBgFrom}, ${form.loginBgTo})`,
                }}
              >
                <div className="flex items-center gap-2.5 rounded-xl bg-white px-4 py-2.5 shadow-md">
                  {form.logoDataUrl ? (
                    <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={form.logoDataUrl}
                        alt="Logo login preview"
                        className="h-full w-full object-contain"
                      />
                    </div>
                  ) : (
                    <div
                      className="flex h-7 w-7 items-center justify-center rounded text-white"
                      style={{ backgroundColor: form.primaryColor }}
                    >
                      <Calculator className="h-4 w-4" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">
                      {form.companyName || "Empresa"}
                    </p>
                    <p className="truncate text-[10px] text-slate-500">
                      {form.companySubtitle || "Subtítulo"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
