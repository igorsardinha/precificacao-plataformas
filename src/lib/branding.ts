import { cache } from "react";
import { prisma } from "./prisma";

export interface BrandingSettingsDTO {
  companyName: string;
  companySubtitle: string;
  headerTitle: string;
  logoDataUrl: string | null;
  primaryColor: string;
  sidebarBgColor: string;
  sidebarTextColor: string;
  accentColor: string;
  loginBgFrom: string;
  loginBgTo: string;
  updatedAt: string;
}

export const DEFAULT_BRANDING: BrandingSettingsDTO = {
  companyName: "PrecificaHub",
  companySubtitle: "Plataformas & Catálogo",
  headerTitle: "Sistema de Precificação de Plataformas",
  logoDataUrl: null,
  primaryColor: "#4f46e5",
  sidebarBgColor: "#0f172a",
  sidebarTextColor: "#f1f5f9",
  accentColor: "#10b981",
  loginBgFrom: "#0f172a",
  loginBgTo: "#1e1b4b",
  updatedAt: new Date(0).toISOString(),
};

export interface BrandingPreset {
  id: string;
  name: string;
  primaryColor: string;
  sidebarBgColor: string;
  sidebarTextColor: string;
  accentColor: string;
  loginBgFrom: string;
  loginBgTo: string;
}

export const BRANDING_PRESETS: BrandingPreset[] = [
  {
    id: "indigo-default",
    name: "Índigo Padrão",
    primaryColor: "#4f46e5",
    sidebarBgColor: "#0f172a",
    sidebarTextColor: "#f1f5f9",
    accentColor: "#10b981",
    loginBgFrom: "#0f172a",
    loginBgTo: "#1e1b4b",
  },
  {
    id: "corporate-blue",
    name: "Azul Corporativo",
    primaryColor: "#2563eb",
    sidebarBgColor: "#0c192c",
    sidebarTextColor: "#f1f5f9",
    accentColor: "#0ea5e9",
    loginBgFrom: "#0c192c",
    loginBgTo: "#1e3a8a",
  },
  {
    id: "emerald-growth",
    name: "Esmeralda",
    primaryColor: "#059669",
    sidebarBgColor: "#071f18",
    sidebarTextColor: "#ecfdf5",
    accentColor: "#10b981",
    loginBgFrom: "#071f18",
    loginBgTo: "#064e3b",
  },
  {
    id: "marketplace-orange",
    name: "Laranja Marketplace",
    primaryColor: "#ea580c",
    sidebarBgColor: "#18181b",
    sidebarTextColor: "#fafafa",
    accentColor: "#f59e0b",
    loginBgFrom: "#18181b",
    loginBgTo: "#431407",
  },
  {
    id: "executive-slate",
    name: "Grafite Executivo",
    primaryColor: "#334155",
    sidebarBgColor: "#090d16",
    sidebarTextColor: "#f8fafc",
    accentColor: "#0284c7",
    loginBgFrom: "#090d16",
    loginBgTo: "#1e293b",
  },
  {
    id: "ruby-retail",
    name: "Vinho Rubi",
    primaryColor: "#be123c",
    sidebarBgColor: "#1c1018",
    sidebarTextColor: "#fff1f2",
    accentColor: "#10b981",
    loginBgFrom: "#1c1018",
    loginBgTo: "#4c0519",
  },
];

function normalizeHex(hex: string, fallback = "#4f46e5"): string {
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toLowerCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHex(hex);
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (val: number) =>
    Math.max(0, Math.min(255, Math.round(val)))
      .toString(16)
      .padStart(2, "0");
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const w = Math.max(0, Math.min(1, weightB));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r * (1 - w) + b.r * w,
    a.g * (1 - w) + b.g * w,
    a.b * (1 - w) + b.b * w
  );
}

export type PrimaryScale = Record<
  "50" | "100" | "200" | "300" | "400" | "500" | "600" | "700" | "800" | "900" | "950",
  string
>;

export function buildPrimaryScale(primaryHex: string): PrimaryScale {
  const base = normalizeHex(primaryHex, "#4f46e5");
  return {
    "50": mixHex(base, "#ffffff", 0.92),
    "100": mixHex(base, "#ffffff", 0.84),
    "200": mixHex(base, "#ffffff", 0.68),
    "300": mixHex(base, "#ffffff", 0.48),
    "400": mixHex(base, "#ffffff", 0.24),
    "500": mixHex(base, "#ffffff", 0.1),
    "600": base,
    "700": mixHex(base, "#0f172a", 0.18),
    "800": mixHex(base, "#0f172a", 0.34),
    "900": mixHex(base, "#0f172a", 0.5),
    "950": mixHex(base, "#000000", 0.68),
  };
}

export function buildBrandingCssVarMap(
  branding: Pick<
    BrandingSettingsDTO,
    | "primaryColor"
    | "sidebarBgColor"
    | "sidebarTextColor"
    | "accentColor"
    | "loginBgFrom"
    | "loginBgTo"
  >
): Record<string, string> {
  const primary = normalizeHex(branding.primaryColor, "#4f46e5");
  const sidebarBg = normalizeHex(branding.sidebarBgColor, "#0f172a");
  const sidebarText = normalizeHex(branding.sidebarTextColor, "#f1f5f9");
  const accent = normalizeHex(branding.accentColor, "#10b981");
  const loginFrom = normalizeHex(branding.loginBgFrom, "#0f172a");
  const loginTo = normalizeHex(branding.loginBgTo, "#1e1b4b");

  const scale = buildPrimaryScale(primary);
  const sidebarSurface = mixHex(sidebarBg, "#ffffff", 0.08);
  const sidebarBorder = mixHex(sidebarBg, "#ffffff", 0.14);
  const sidebarMuted = mixHex(sidebarText, sidebarBg, 0.38);

  return {
    "--brand-primary": primary,
    "--brand-primary-hover": scale["700"],
    "--brand-sidebar-bg": sidebarBg,
    "--brand-sidebar-surface": sidebarSurface,
    "--brand-sidebar-border": sidebarBorder,
    "--brand-sidebar-text": sidebarText,
    "--brand-sidebar-muted": sidebarMuted,
    "--brand-accent": accent,
    "--brand-login-from": loginFrom,
    "--brand-login-to": loginTo,
    "--color-indigo-50": scale["50"],
    "--color-indigo-100": scale["100"],
    "--color-indigo-200": scale["200"],
    "--color-indigo-300": scale["300"],
    "--color-indigo-400": scale["400"],
    "--color-indigo-500": scale["500"],
    "--color-indigo-600": scale["600"],
    "--color-indigo-700": scale["700"],
    "--color-indigo-800": scale["800"],
    "--color-indigo-900": scale["900"],
    "--color-indigo-950": scale["950"],
  };
}

export function buildBrandingCssVariables(
  branding: Pick<
    BrandingSettingsDTO,
    | "primaryColor"
    | "sidebarBgColor"
    | "sidebarTextColor"
    | "accentColor"
    | "loginBgFrom"
    | "loginBgTo"
  >
): string {
  const vars = buildBrandingCssVarMap(branding);
  const lines = Object.entries(vars).map(([key, value]) => `  ${key}: ${value};`);
  return `:root {\n${lines.join("\n")}\n}`;
}

export const getBrandingSettings = cache(
  async (): Promise<BrandingSettingsDTO> => {
    try {
      const row = await prisma.companySettings.findUnique({
        where: { id: 1 },
      });
      if (!row) {
        return DEFAULT_BRANDING;
      }
      return {
        companyName: row.companyName,
        companySubtitle: row.companySubtitle,
        headerTitle: row.headerTitle,
        logoDataUrl: row.logoDataUrl,
        primaryColor: row.primaryColor,
        sidebarBgColor: row.sidebarBgColor,
        sidebarTextColor: row.sidebarTextColor,
        accentColor: row.accentColor,
        loginBgFrom: row.loginBgFrom,
        loginBgTo: row.loginBgTo,
        updatedAt: row.updatedAt.toISOString(),
      };
    } catch {
      return DEFAULT_BRANDING;
    }
  }
);
