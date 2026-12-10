import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";
import { getHeaderNotificationsForUser } from "@/lib/notifications";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [user, branding] = await Promise.all([
    getCurrentUser(),
    getBrandingSettings(),
  ]);

  if (!user) {
    redirect("/login");
  }

  const initialNotifications = await getHeaderNotificationsForUser(user);

  return (
    <AppShell
      user={user}
      branding={branding}
      initialNotifications={initialNotifications}
    >
      {children}
    </AppShell>
  );
}
