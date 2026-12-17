import type { MarketplaceConnection } from "@prisma/client";
import { decryptSecret, encryptSecret } from "./crypto-tokens";
import { prisma } from "./prisma";

export const ML_PROVIDER_KEY = "mercadolivre";
export const ML_OAUTH_COOKIE_NAME = "ml_oauth_ctx";

export interface MlConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  configured: boolean;
}

export function getMlConfig(requestOrigin?: string): MlConfig {
  const clientId = process.env.ML_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.ML_CLIENT_SECRET?.trim() ?? "";
  const configuredRedirect = process.env.ML_REDIRECT_URI?.trim() ?? "";
  const fallbackOrigin =
    requestOrigin ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3030");
  const redirectUri =
    configuredRedirect ||
    `${fallbackOrigin.replace(/\/$/, "")}/api/integrations/mercadolivre/callback`;

  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId && clientSecret),
  };
}

interface MlTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  user_id: number;
  scope?: string;
}

export async function exchangeMlCode(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<MlTokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: params.clientId,
    client_secret: params.clientSecret,
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  });

  const response = await fetch("https://api.mercadolibre.com/oauth/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body,
  });

  const json = await response.json();
  if (!response.ok || !json.access_token) {
    throw new Error(
      json.message ||
        json.error_description ||
        "Falha ao autenticar código OAuth do Mercado Livre."
    );
  }
  return json as MlTokenResponse;
}

export async function refreshMlToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<MlTokenResponse> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: params.clientId,
    client_secret: params.clientSecret,
    refresh_token: params.refreshToken,
  });

  const response = await fetch("https://api.mercadolibre.com/oauth/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body,
  });

  const json = await response.json();
  if (!response.ok || !json.access_token) {
    throw new Error(
      json.message || "Falha ao renovar token de acesso do Mercado Livre."
    );
  }
  return json as MlTokenResponse;
}

export async function getValidMlAccessToken(
  connection: MarketplaceConnection
): Promise<string> {
  const nowPlusBuffer = Date.now() + 10 * 60 * 1000;
  if (connection.tokenExpiresAt.getTime() > nowPlusBuffer) {
    return decryptSecret(connection.accessTokenEncrypted);
  }

  const config = getMlConfig();
  if (!config.configured) {
    throw new Error(
      "Credenciais ML_CLIENT_ID / ML_CLIENT_SECRET não configuradas para renovar o token."
    );
  }

  const currentRefresh = decryptSecret(connection.refreshTokenEncrypted);
  const refreshed = await refreshMlToken({
    refreshToken: currentRefresh,
    clientId: config.clientId,
    clientSecret: config.clientSecret,
  });

  const nextExpiresAt = new Date(
    Date.now() + Math.max(60, refreshed.expires_in) * 1000
  );

  await prisma.marketplaceConnection.update({
    where: { id: connection.id },
    data: {
      accessTokenEncrypted: encryptSecret(refreshed.access_token),
      refreshTokenEncrypted: encryptSecret(
        refreshed.refresh_token || currentRefresh
      ),
      tokenExpiresAt: nextExpiresAt,
      scope: refreshed.scope ?? connection.scope,
    },
  });

  return refreshed.access_token;
}

export async function fetchMlSellerProfile(accessToken: string): Promise<{
  id: number;
  nickname: string;
  site_id: string;
}> {
  const response = await fetch("https://api.mercadolibre.com/users/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const json = await response.json();
  if (!response.ok || !json.id) {
    throw new Error(
      json.message || "Não foi possível consultar perfil do vendedor no ML."
    );
  }
  return {
    id: Number(json.id),
    nickname: String(json.nickname ?? `ML-${json.id}`),
    site_id: String(json.site_id ?? "MLB"),
  };
}

export interface MlSyncedListingInput {
  externalItemId: string;
  variationId: string;
  title: string;
  sellerSku: string | null;
  gtin: string | null;
  listingTypeId: string | null;
  categoryId: string | null;
  status: string;
  channelPrice: number;
  availableQuantity: number;
  permalink: string | null;
}

interface RawMlAttribute {
  id?: string;
  value_name?: string | null;
}

interface RawMlVariation {
  id?: number | string;
  price?: number;
  available_quantity?: number;
  seller_custom_field?: string | null;
  attributes?: RawMlAttribute[];
  attribute_combinations?: Array<{ value_name?: string | null }>;
}

interface RawMlItemBody {
  id?: string;
  title?: string;
  price?: number;
  available_quantity?: number;
  status?: string;
  listing_type_id?: string;
  category_id?: string;
  permalink?: string;
  seller_custom_field?: string | null;
  attributes?: RawMlAttribute[];
  variations?: RawMlVariation[];
}

function extractAttrValue(
  attrs: RawMlAttribute[] | undefined,
  ids: readonly string[]
): string | null {
  if (!attrs) return null;
  for (const attr of attrs) {
    if (attr.id && ids.includes(attr.id) && attr.value_name) {
      return String(attr.value_name).trim();
    }
  }
  return null;
}

export async function fetchMlSellerItems(
  accessToken: string,
  sellerId: string
): Promise<MlSyncedListingInput[]> {
  const itemIds: string[] = [];
  let offset = 0;
  const pageLimit = 50;

  // Pagina até 250 anúncios por sincronização para manter execução rápida em serverless
  while (itemIds.length < 250) {
    const searchUrl = `https://api.mercadolibre.com/users/${encodeURIComponent(
      sellerId
    )}/items/search?limit=${pageLimit}&offset=${offset}`;
    const res = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        data.message || "Falha ao listar anúncios do vendedor no Mercado Livre."
      );
    }

    const batchIds: string[] = Array.isArray(data.results) ? data.results : [];
    itemIds.push(...batchIds);

    const total = Number(data.paging?.total ?? batchIds.length);
    offset += batchIds.length;
    if (batchIds.length === 0 || offset >= total) {
      break;
    }
  }

  const parsed: MlSyncedListingInput[] = [];
  for (let i = 0; i < itemIds.length; i += 20) {
    const chunk = itemIds.slice(i, i + 20);
    const itemsUrl = `https://api.mercadolibre.com/items?ids=${chunk.join(",")}&include_attributes=all`;
    const res = await fetch(itemsUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const json = await res.json();
    if (!res.ok || !Array.isArray(json)) {
      throw new Error("Falha ao obter detalhes em lote dos anúncios ML.");
    }

    for (const entry of json) {
      if (entry.code !== 200 || !entry.body) continue;
      const item = entry.body as RawMlItemBody;
      if (!item.id) continue;

      const rootSku =
        item.seller_custom_field?.trim() ||
        extractAttrValue(item.attributes, ["SELLER_SKU"]);
      const rootGtin = extractAttrValue(item.attributes, ["GTIN", "EAN"]);

      if (Array.isArray(item.variations) && item.variations.length > 0) {
        for (const variation of item.variations) {
          const varLabel = (variation.attribute_combinations ?? [])
            .map((c) => c.value_name)
            .filter(Boolean)
            .join(" / ");
          const varSku =
            variation.seller_custom_field?.trim() ||
            extractAttrValue(variation.attributes, ["SELLER_SKU"]) ||
            rootSku;
          const varGtin =
            extractAttrValue(variation.attributes, ["GTIN", "EAN"]) || rootGtin;

          parsed.push({
            externalItemId: item.id,
            variationId: String(variation.id ?? ""),
            title: varLabel
              ? `${item.title ?? item.id} (${varLabel})`
              : (item.title ?? item.id),
            sellerSku: varSku || null,
            gtin: varGtin || null,
            listingTypeId: item.listing_type_id ?? null,
            categoryId: item.category_id ?? null,
            status: item.status ?? "active",
            channelPrice: Number(variation.price ?? item.price ?? 0),
            availableQuantity: Number(
              variation.available_quantity ?? item.available_quantity ?? 0
            ),
            permalink: item.permalink ?? null,
          });
        }
      } else {
        parsed.push({
          externalItemId: item.id,
          variationId: "",
          title: item.title ?? item.id,
          sellerSku: rootSku || null,
          gtin: rootGtin || null,
          listingTypeId: item.listing_type_id ?? null,
          categoryId: item.category_id ?? null,
          status: item.status ?? "active",
          channelPrice: Number(item.price ?? 0),
          availableQuantity: Number(item.available_quantity ?? 0),
          permalink: item.permalink ?? null,
        });
      }
    }
  }

  return parsed;
}

export async function updateMlItemPriceAndStock(
  accessToken: string,
  params: {
    externalItemId: string;
    variationId: string;
    price?: number;
    availableQuantity?: number;
  }
): Promise<void> {
  const { externalItemId, variationId, price, availableQuantity } = params;

  let payload: Record<string, unknown>;
  if (variationId && variationId.trim() !== "") {
    const variationPatch: Record<string, unknown> = {
      id: Number.isNaN(Number(variationId)) ? variationId : Number(variationId),
    };
    if (price !== undefined) variationPatch.price = Number(price.toFixed(2));
    if (availableQuantity !== undefined) {
      variationPatch.available_quantity = Math.max(
        0,
        Math.floor(availableQuantity)
      );
    }
    payload = { variations: [variationPatch] };
  } else {
    payload = {};
    if (price !== undefined) payload.price = Number(price.toFixed(2));
    if (availableQuantity !== undefined) {
      payload.available_quantity = Math.max(0, Math.floor(availableQuantity));
    }
  }

  const response = await fetch(
    `https://api.mercadolibre.com/items/${encodeURIComponent(externalItemId)}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    throw new Error(
      errJson.message ||
        `Mercado Livre recusou atualização do anúncio ${externalItemId} (HTTP ${response.status}).`
    );
  }
}
