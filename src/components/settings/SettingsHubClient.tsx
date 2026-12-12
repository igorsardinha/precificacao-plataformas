"use client";

import { Palette, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { BrandingSettingsClient } from "@/components/settings/BrandingSettingsClient";
import { SystemParametersClient } from "@/components/settings/SystemParametersClient";
import type { BrandingSettingsDTO } from "@/lib/branding";
import type { SystemParametersDTO } from "@/lib/system-parameters-shared";

export type SettingsTab = "parametros" | "personalizacao";

interface SettingsHubClientProps {
  initialTab: SettingsTab;
  initialBranding: BrandingSettingsDTO;
  initialParameters: SystemParametersDTO;
  canViewParameters: boolean;
  canEditParameters: boolean;
  canViewBranding: boolean;
  canEditBranding: boolean;
}

export function SettingsHubClient({
  initialTab,
  initialBranding,
  initialParameters,
  canViewParameters,
  canEditParameters,
  canViewBranding,
  canEditBranding,
}: SettingsHubClientProps) {
  const safeInitialTab: SettingsTab =
    initialTab === "parametros"
      ? canViewParameters
        ? "parametros"
        : "personalizacao"
      : canViewBranding
        ? "personalizacao"
        : "parametros";

  const [activeTab, setActiveTab] = useState<SettingsTab>(safeInitialTab);

  function handleSelectTab(tab: SettingsTab) {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const targetUrl =
        tab === "parametros"
          ? "/configuracoes?tab=parametros"
          : "/configuracoes?tab=personalizacao";
      window.history.replaceState(null, "", targetUrl);
    }
  }

  return (
    <div className="space-y-5">
      {canViewParameters && canViewBranding ? (
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => handleSelectTab("parametros")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "parametros"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Parâmetros</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab("personalizacao")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "personalizacao"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Personalização</span>
          </button>
        </div>
      ) : null}

      {activeTab === "parametros" && canViewParameters ? (
        <SystemParametersClient
          initialParameters={initialParameters}
          canEdit={canEditParameters}
        />
      ) : canViewBranding ? (
        <BrandingSettingsClient
          initialBranding={initialBranding}
          canEdit={canEditBranding}
        />
      ) : null}
    </div>
  );
}
