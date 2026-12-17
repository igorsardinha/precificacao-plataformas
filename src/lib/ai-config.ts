import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { normalizeAiModel } from "./system-parameters-shared";

export type ActiveAiProvider = "google_direct" | "ai_gateway" | "none";

export interface AiProviderStatus {
  configured: boolean;
  provider: ActiveAiProvider;
  label: string;
}

export function extractGoogleModelName(model?: string | null): string {
  const normalized = normalizeAiModel(model);
  if (normalized.startsWith("google/")) {
    return normalized.slice("google/".length);
  }
  return "gemini-2.5-flash";
}

export function detectAiProvider(
  env: Record<string, string | undefined> = process.env
): AiProviderStatus {
  const directGoogleKey =
    env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || env.GEMINI_API_KEY?.trim();
  if (directGoogleKey) {
    return {
      configured: true,
      provider: "google_direct",
      label: "Google Gemini (API Key gratuita)",
    };
  }

  const gatewayAuth =
    env.AI_GATEWAY_API_KEY?.trim() || env.VERCEL_OIDC_TOKEN?.trim();
  if (gatewayAuth) {
    return {
      configured: true,
      provider: "ai_gateway",
      label: "Vercel AI Gateway",
    };
  }

  return {
    configured: false,
    provider: "none",
    label: "Modo Diagnóstico local",
  };
}

export function isAiGatewayConfigured(): boolean {
  return detectAiProvider().configured;
}

export function resolveAiModelId(model?: string | null): string {
  const status = detectAiProvider();
  if (status.provider === "google_direct") {
    return extractGoogleModelName(model);
  }
  return normalizeAiModel(model);
}

export function resolveLanguageModel(model?: string | null) {
  const status = detectAiProvider();
  if (status.provider === "google_direct") {
    const apiKey =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      "";
    const google = createGoogleGenerativeAI({ apiKey });
    return google(extractGoogleModelName(model));
  }
  return normalizeAiModel(model);
}
