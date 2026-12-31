import { ManualClient } from "@/components/manual/ManualClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";
import { hasPermission } from "@/lib/permissions";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function ManualPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "manual:view")) {
    return (
      <AccessDenied
        title="Acesso restrito ao Manual de Uso"
        description="Seu perfil não possui permissão para acessar o Manual de Uso."
      />
    );
  }

  const [branding, sysParams] = await Promise.all([
    getBrandingSettings(),
    getSystemParameters(),
  ]);

  return (
    <ManualClient
      companyName={branding.companyName}
      userPermissions={user.permissions}
      enableInventoryManagement={sysParams.enableInventoryManagement}
      enableAiCopilot={sysParams.enableAiCopilot}
      enableMarketplaceIntegrations={sysParams.enableMarketplaceIntegrations}
    />
  );
}
