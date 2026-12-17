import crypto from "node:crypto";

export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function buildMlAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL("https://auth.mercadolivre.com.br/authorization");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export function matchListingToProduct(
  listing: { sellerSku?: string | null; gtin?: string | null },
  products: readonly { id: number; sku: string; ean: string | null }[]
): number | null {
  const skuCandidate = listing.sellerSku?.trim().toLowerCase();
  if (skuCandidate) {
    const skuMatch = products.find(
      (p) => p.sku.trim().toLowerCase() === skuCandidate
    );
    if (skuMatch) return skuMatch.id;
  }

  const gtinCandidate = listing.gtin?.trim().toLowerCase();
  if (gtinCandidate) {
    const gtinMatch = products.find(
      (p) => p.ean && p.ean.trim().toLowerCase() === gtinCandidate
    );
    if (gtinMatch) return gtinMatch.id;
  }

  return null;
}
