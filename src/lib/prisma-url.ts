/**
 * Ajusta parâmetros de pool na URL do PostgreSQL para ambientes serverless
 * (Vercel), evitando esgotamento de conexões (`too many connections`).
 */
export function buildPrismaDatasourceUrl(
  rawUrl: string | undefined,
  env: Record<string, string | undefined> = process.env
): string | undefined {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    return trimmed;
  }

  const isServerlessOrProd =
    env.VERCEL === "1" || env.NODE_ENV === "production";

  if (!isServerlessOrProd) {
    return trimmed;
  }

  if (!parsed.searchParams.has("connection_limit")) {
    const customLimit = env.PRISMA_CONNECTION_LIMIT?.trim();
    const limit =
      customLimit && Number.isInteger(Number(customLimit)) && Number(customLimit) > 0
        ? customLimit
        : "1";
    parsed.searchParams.set("connection_limit", limit);
  }

  if (!parsed.searchParams.has("pool_timeout")) {
    parsed.searchParams.set("pool_timeout", "30");
  }

  return parsed.toString();
}
