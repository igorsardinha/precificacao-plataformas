import { ManualClient } from "@/components/manual/ManualClient";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function ManualPage() {
  const user = await getCurrentUser();
  if (!user) return null;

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
