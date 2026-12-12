import {
  SettingsHubClient,
  type SettingsTab,
} from "@/components/settings/SettingsHubClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";
import { hasPermission } from "@/lib/permissions";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "settings:view")) {
    return (
      <AccessDenied
        title="Acesso restrito às Configurações"
        description="Seu perfil não possui permissão para visualizar ou alterar parâmetros e personalização da empresa."
      />
    );
  }

  const { tab } = await searchParams;
  const initialTab: SettingsTab =
    tab === "parametros" ? "parametros" : "personalizacao";

  const [branding, parameters] = await Promise.all([
    getBrandingSettings(),
    getSystemParameters(),
  ]);

  return (
    <SettingsHubClient
      initialTab={initialTab}
      initialBranding={branding}
      initialParameters={parameters}
      canEdit={hasPermission(user.permissions, "settings:edit")}
    />
  );
}
