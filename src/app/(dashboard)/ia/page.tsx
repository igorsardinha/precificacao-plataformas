import { AiCopilotClient } from "@/components/ai/AiCopilotClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { detectAiProvider, resolveAiModelId } from "@/lib/ai-config";
import { loadAiOperationalContext } from "@/lib/ai-data-server";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

export default async function CopilotoIaPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "ai:use")) {
    return (
      <AccessDenied
        title="Acesso restrito ao Copiloto IA"
        description="Seu perfil não possui permissão para utilizar as ferramentas de Inteligência Artificial."
      />
    );
  }

  const context = await loadAiOperationalContext();
  const providerStatus = detectAiProvider();

  return (
    <AiCopilotClient
      aiConfigured={providerStatus.configured}
      providerLabel={providerStatus.label}
      aiModel={resolveAiModelId(context.sysParams.aiModel)}
      enableInventoryManagement={context.sysParams.enableInventoryManagement}
      initialDiagnostics={context.diagnostics}
    />
  );
}
