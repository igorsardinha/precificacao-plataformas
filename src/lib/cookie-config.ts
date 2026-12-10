/**
 * Determina se o cookie de sessão deve usar a flag `Secure` (HTTPS-only).
 * Permite sobrescrita explícita via `COOKIE_SECURE=false` quando o deploy inicial
 * estiver acessível apenas por HTTP (ex.: IP público sem domínio/TLS).
 */
export function isSessionCookieSecure(
  env: Record<string, string | undefined> = process.env
): boolean {
  const explicit = env.COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === "true" || explicit === "1") return true;
  if (explicit === "false" || explicit === "0") return false;
  return env.NODE_ENV === "production";
}
