import { SettingsHubClient } from "@/components/settings/SettingsHubClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";
import { hasPermission } from "@/lib/permissions";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function ParametrosPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "settings:view")) {
    return (
      <AccessDenied
        title="Acesso restrito aos Parâmetros"
        description="Seu perfil não possui permissão para visualizar ou alterar os parâmetros do sistema."
      />
    );
  }

  const [branding, parameters] = await Promise.all([
    getBrandingSettings(),
    getSystemParameters(),
  ]);

  return (
    <SettingsHubClient
      initialTab="parametros"
      initialBranding={branding}
      initialParameters={parameters}
      canEdit={hasPermission(user.permissions, "settings:edit")}
    />
  );
}
