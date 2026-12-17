import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth";
import { isSessionCookieSecure } from "@/lib/cookie-config";
import { getMlConfig, ML_OAUTH_COOKIE_NAME } from "@/lib/mercadolivre-api";
import { buildMlAuthUrl, generatePkcePair } from "@/lib/mercadolivre-utils";
import { getSystemParameters } from "@/lib/system-parameters";

export async function GET(request: Request) {
  const auth = await requireApiPermission("integrations:manage");
  if (auth.response) return auth.response;

  const requestUrl = new URL(request.url);
  const sysParams = await getSystemParameters();
  if (!sysParams.enableMarketplaceIntegrations) {
    return NextResponse.redirect(
      new URL("/integracoes/mercadolivre", requestUrl.origin)
    );
  }

  const config = getMlConfig(requestUrl.origin);
  if (!config.configured) {
    return NextResponse.redirect(
      new URL(
        "/integracoes/mercadolivre?error=missing_credentials",
        requestUrl.origin
      )
    );
  }

  const state = crypto.randomBytes(16).toString("hex");
  const { codeVerifier, codeChallenge } = generatePkcePair();

  const authUrl = buildMlAuthUrl({
    clientId: config.clientId,
    redirectUri: config.redirectUri,
    state,
    codeChallenge,
  });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(
    ML_OAUTH_COOKIE_NAME,
    JSON.stringify({
      state,
      codeVerifier,
      redirectUri: config.redirectUri,
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: isSessionCookieSecure(),
      path: "/",
      maxAge: 10 * 60,
    }
  );

  return response;
}
