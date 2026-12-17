import { normalizeAiModel } from "./system-parameters-shared";

export function isAiGatewayConfigured(): boolean {
  return Boolean(
    process.env.AI_GATEWAY_API_KEY?.trim() ||
      process.env.VERCEL_OIDC_TOKEN?.trim()
  );
}

export function resolveAiModelId(model?: string | null): string {
  return normalizeAiModel(model);
}
