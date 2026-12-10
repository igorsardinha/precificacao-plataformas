import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { CSSProperties } from "react";
import {
  buildBrandingCssVarMap,
  getBrandingSettings,
} from "@/lib/branding";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getBrandingSettings();
  return {
    title: `${branding.companyName} — ${branding.headerTitle}`,
    description:
      "Sistema de gestão de produtos, perfis de acesso e plataformas para precificação multicanal.",
    icons: branding.logoDataUrl
      ? { icon: branding.logoDataUrl }
      : undefined,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const branding = await getBrandingSettings();
  const brandingStyle = buildBrandingCssVarMap(branding) as CSSProperties;

  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} h-full antialiased`}
      style={brandingStyle}
      suppressHydrationWarning
    >
      <body
        className="min-h-full bg-slate-50 text-slate-900"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
