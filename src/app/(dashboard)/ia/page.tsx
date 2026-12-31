import { Bot, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { AiCopilotClient } from "@/components/ai/AiCopilotClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { detectAiProvider, resolveAiModelId } from "@/lib/ai-config";
import { loadAiOperationalContext } from "@/lib/ai-data-server";
import { getCurrentUser } from "@/lib/auth";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";

export default async function CopilotoIaPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  const canUseChat = hasPermission(user.permissions, "ai:use");
  const canUseOptimizer = hasPermission(user.permissions, "ai:optimizer");

  if (!hasAnyPermission(user.permissions, ["ai:use", "ai:optimizer"])) {
    return (
      <AccessDenied
        title="Acesso restrito ao Copiloto IA"
        description="Seu perfil não possui permissão para utilizar o Copiloto IA ou o Otimizador de Degraus."
      />
    );
  }

  const { tab } = await searchParams;
  let initialTab: "chat" | "diagnostico" | "otimizador" =
    tab === "otimizador"
      ? "otimizador"
      : tab === "diagnostico"
        ? "diagnostico"
        : "chat";
  if (!canUseChat && canUseOptimizer) {
    initialTab = "otimizador";
  } else if (initialTab === "otimizador" && !canUseOptimizer) {
    initialTab = "chat";
  }

  const context = await loadAiOperationalContext();
  if (!context.sysParams.enableAiCopilot) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Bot className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Copiloto de IA desativado
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
          O parâmetro global &ldquo;Ativar Copiloto de IA&rdquo; está desativado
          nas configurações do sistema.
        </p>
        {hasPermission(user.permissions, "parameters:view") ? (
          <Link
            href="/parametros"
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Ativar em Parâmetros</span>
          </Link>
        ) : null}
      </div>
    );
  }

  const providerStatus = detectAiProvider();

  return (
    <AiCopilotClient
      aiConfigured={providerStatus.configured}
      providerLabel={providerStatus.label}
      aiModel={resolveAiModelId(context.sysParams.aiModel)}
      enableInventoryManagement={context.sysParams.enableInventoryManagement}
      initialTab={initialTab}
      initialDiagnostics={context.diagnostics}
      initialPriceCliffOpportunities={
        canUseOptimizer ? context.priceCliffOpportunities : []
      }
      canUseChat={canUseChat}
      canUseOptimizer={canUseOptimizer}
    />
  );
}
