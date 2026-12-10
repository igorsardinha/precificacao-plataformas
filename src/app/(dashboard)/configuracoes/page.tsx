import { BrandingSettingsClient } from "@/components/settings/BrandingSettingsClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";
import { hasPermission } from "@/lib/permissions";

export default async function ConfiguracoesPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "settings:view")) {
    return (
      <AccessDenied
        title="Acesso restrito à Personalização"
        description="Seu perfil não possui permissão para visualizar ou alterar a identidade visual da empresa."
      />
    );
  }

  const branding = await getBrandingSettings();

  return (
    <BrandingSettingsClient
      initialBranding={branding}
      canEdit={hasPermission(user.permissions, "settings:edit")}
    />
  );
}
