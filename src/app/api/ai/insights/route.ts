import { generateText } from "ai";
import { NextResponse } from "next/server";
import {
  detectAiProvider,
  resolveAiModelId,
  resolveLanguageModel,
} from "@/lib/ai-config";
import { loadAiOperationalContext } from "@/lib/ai-data-server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission(["ai:use", "ai:optimizer"]);
    if (auth.response) return auth.response;
    const canUseOptimizer = hasPermission(auth.user.permissions, "ai:optimizer");

    const context = await loadAiOperationalContext();
    const { sysParams, report, diagnostics, priceCliffOpportunities } = context;

    if (!sysParams.enableAiCopilot) {
      return NextResponse.json(
        { error: "O Copiloto de IA está desativado nos Parâmetros do Sistema." },
        { status: 400 }
      );
    }

    let mode: "ai" | "deterministic" = "deterministic";
    let executiveNarrative = diagnostics.summaryText;

    const providerStatus = detectAiProvider();

    if (providerStatus.configured) {
      try {
        const promptData = {
          summary: report.summary,
          platformMetrics: report.platformMetrics.map((m) => ({
            platformName: m.platformName,
            pricedCount: m.pricedCount,
            averageMarginPercent: m.averageMarginPercent,
            negativeProfitCount: m.negativeProfitCount,
            lowMarginCount: m.lowMarginCount,
          })),
          findings: diagnostics.findings,
          topPriceCliffOpportunities: canUseOptimizer
            ? priceCliffOpportunities.slice(0, 8).map((opp) => ({
                sku: opp.sku,
                platformName: opp.platformName,
                sourceLabel: opp.sourceLabel,
                direction: opp.direction,
                currentPrice: opp.currentPrice,
                suggestedPrice: opp.suggestedPrice,
                netProfitGain: opp.netProfitGain,
                reason: opp.reason,
              }))
            : [],
        };

        const llm = await generateText({
          model: resolveLanguageModel(sysParams.aiModel),
          maxRetries: 1,
          system:
            "Você é um consultor financeiro de e-commerce brasileiro. Resuma o diagnóstico em português (pt-BR) em até 4 tópicos curtos e acionáveis, sem inventar números além dos fornecidos.",
          prompt: `Dados atuais da operação:\n${JSON.stringify(promptData)}`,
        });

        if (llm.text.trim()) {
          mode = "ai";
          executiveNarrative = llm.text.trim();
        }
      } catch (llmError) {
        console.warn("AI insights fallback to deterministic:", llmError);
      }
    }

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "ai",
      summary: `Executou Diagnóstico Inteligente (${mode === "ai" ? "LLM + Regras" : "Motor Determinístico"}).`,
      details: { score: diagnostics.score, findings: diagnostics.findings.length },
      request,
    });

    return NextResponse.json({
      mode,
      modelUsed: mode === "ai" ? resolveAiModelId(sysParams.aiModel) : null,
      diagnostics,
      priceCliffOpportunities: canUseOptimizer ? priceCliffOpportunities : [],
      executiveNarrative,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível gerar o diagnóstico inteligente."
    );
  }
}
