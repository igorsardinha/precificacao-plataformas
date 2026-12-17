import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";
import { getHeaderNotificationsForUser } from "@/lib/notifications";
import { getSystemParameters } from "@/lib/system-parameters";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [user, branding, systemParameters] = await Promise.all([
    getCurrentUser(),
    getBrandingSettings(),
    getSystemParameters(),
  ]);

  if (!user) {
    redirect("/login");
  }

  const initialNotifications = await getHeaderNotificationsForUser(user);

  return (
    <AppShell
      user={user}
      branding={branding}
      enableInventoryManagement={systemParameters.enableInventoryManagement}
      enableAiCopilot={systemParameters.enableAiCopilot}
      enableMarketplaceIntegrations={
        systemParameters.enableMarketplaceIntegrations
      }
      forceDefaultPasswordChange={systemParameters.forceDefaultPasswordChange}
      initialNotifications={initialNotifications}
    >
      {children}
    </AppShell>
  );
}
