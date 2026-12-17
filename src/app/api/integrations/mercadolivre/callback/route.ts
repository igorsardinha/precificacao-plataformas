import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto-tokens";
import {
  exchangeMlCode,
  fetchMlSellerProfile,
  getMlConfig,
  ML_OAUTH_COOKIE_NAME,
  ML_PROVIDER_KEY,
} from "@/lib/mercadolivre-api";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const baseTarget = new URL("/integracoes/mercadolivre", requestUrl.origin);

  const user = await getCurrentUser();
  if (!user || !hasPermission(user.permissions, "integrations:manage")) {
    baseTarget.searchParams.set("error", "unauthorized");
    return NextResponse.redirect(baseTarget);
  }

  const oauthError = requestUrl.searchParams.get("error");
  if (oauthError) {
    baseTarget.searchParams.set("error", oauthError);
    return NextResponse.redirect(baseTarget);
  }

  const code = requestUrl.searchParams.get("code");
  const state = requestUrl.searchParams.get("state");

  const cookieStore = await cookies();
  const rawCtx = cookieStore.get(ML_OAUTH_COOKIE_NAME)?.value;
  if (!code || !state || !rawCtx) {
    baseTarget.searchParams.set("error", "invalid_oauth_state");
    return NextResponse.redirect(baseTarget);
  }

  let parsedCtx: { state: string; codeVerifier: string; redirectUri: string };
  try {
    parsedCtx = JSON.parse(rawCtx);
  } catch {
    baseTarget.searchParams.set("error", "invalid_oauth_state");
    return NextResponse.redirect(baseTarget);
  }

  if (parsedCtx.state !== state) {
    baseTarget.searchParams.set("error", "state_mismatch");
    return NextResponse.redirect(baseTarget);
  }

  const config = getMlConfig(requestUrl.origin);
  if (!config.configured) {
    baseTarget.searchParams.set("error", "missing_credentials");
    return NextResponse.redirect(baseTarget);
  }

  try {
    const tokenData = await exchangeMlCode({
      code,
      codeVerifier: parsedCtx.codeVerifier,
      redirectUri: parsedCtx.redirectUri || config.redirectUri,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
    });

    const profile = await fetchMlSellerProfile(tokenData.access_token);
    const mlPlatform = await prisma.platform.findFirst({
      where: {
        OR: [
          { slug: "mercado-livre" },
          { name: { contains: "Mercado Livre", mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    const tokenExpiresAt = new Date(
      Date.now() + Math.max(60, tokenData.expires_in) * 1000
    );

    const connection = await prisma.marketplaceConnection.upsert({
      where: { provider: ML_PROVIDER_KEY },
      update: {
        platformId: mlPlatform?.id ?? null,
        sellerId: String(profile.id),
        sellerNickname: profile.nickname,
        siteId: profile.site_id,
        accessTokenEncrypted: encryptSecret(tokenData.access_token),
        refreshTokenEncrypted: encryptSecret(tokenData.refresh_token ?? ""),
        tokenExpiresAt,
        scope: tokenData.scope ?? null,
        active: true,
      },
      create: {
        provider: ML_PROVIDER_KEY,
        platformId: mlPlatform?.id ?? null,
        sellerId: String(profile.id),
        sellerNickname: profile.nickname,
        siteId: profile.site_id,
        accessTokenEncrypted: encryptSecret(tokenData.access_token),
        refreshTokenEncrypted: encryptSecret(tokenData.refresh_token ?? ""),
        tokenExpiresAt,
        scope: tokenData.scope ?? null,
        active: true,
      },
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      action: "CREATE",
      entity: "integration",
      entityId: connection.id,
      summary: `Conectou conta Mercado Livre "${profile.nickname}" (Seller #${profile.id}).`,
      request,
    });

    baseTarget.searchParams.set("connected", "1");
    const response = NextResponse.redirect(baseTarget);
    response.cookies.delete(ML_OAUTH_COOKIE_NAME);
    return response;
  } catch (error) {
    console.error("ML OAuth callback error:", error);
    baseTarget.searchParams.set("error", "token_exchange_failed");
    const response = NextResponse.redirect(baseTarget);
    response.cookies.delete(ML_OAUTH_COOKIE_NAME);
    return response;
  }
}
