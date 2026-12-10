import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentUser } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";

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

  return (
    <AppShell user={user} branding={branding}>
      {children}
    </AppShell>
  );
}
