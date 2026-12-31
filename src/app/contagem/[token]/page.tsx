import { headers } from "next/headers";
import { MobileStockCountClient } from "@/components/inventory/MobileStockCountClient";
import { getBrandingSettings } from "@/lib/branding";
import {
  isMobileUserAgent,
  normalizeStockCountStatus,
} from "@/lib/stock-count";
import {
  resolveStockCountByToken,
  serializeStockCountItem,
} from "@/lib/stock-count-server";
import { getSystemParameters } from "@/lib/system-parameters";

export const dynamic = "force-dynamic";

export default async function MobileStockCountPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const [{ token }, headerList, branding, sysParams] = await Promise.all([
    params,
    headers(),
    getBrandingSettings(),
    getSystemParameters(),
  ]);

  const userAgent = headerList.get("user-agent");
  const secChUaMobile = headerList.get("sec-ch-ua-mobile");
  const serverIsMobile = isMobileUserAgent(userAgent, secChUaMobile);

  if (!sysParams.enableInventoryManagement) {
    return (
      <MobileStockCountClient
        token={token}
        serverIsMobile={serverIsMobile}
        companyName={branding.companyName}
        primaryColor={branding.primaryColor}
        initialState="disabled"
        initialSession={null}
        initialItems={[]}
      />
    );
  }

  const rawSession = await resolveStockCountByToken(token);
  if (!rawSession) {
    return (
      <MobileStockCountClient
        token={token}
        serverIsMobile={serverIsMobile}
        companyName={branding.companyName}
        primaryColor={branding.primaryColor}
        initialState="invalid"
        initialSession={null}
        initialItems={[]}
      />
    );
  }

  const status = normalizeStockCountStatus(rawSession.status);
  const isExpired = rawSession.expiresAt <= new Date();

  let initialState:
    | "open"
    | "finished"
    | "applied"
    | "cancelled"
    | "expired" = status;
  if (status === "open" && isExpired) {
    initialState = "expired";
  }

  return (
    <MobileStockCountClient
      token={token}
      serverIsMobile={serverIsMobile}
      companyName={branding.companyName}
      primaryColor={branding.primaryColor}
      initialState={initialState}
      initialSession={{
        id: rawSession.id,
        title: rawSession.title,
        warehouseName: rawSession.warehouse.name,
        status,
        expiresAt: rawSession.expiresAt.toISOString(),
        startedAt: rawSession.startedAt?.toISOString() ?? null,
        finishedAt: rawSession.finishedAt?.toISOString() ?? null,
      }}
      initialItems={rawSession.items.map(serializeStockCountItem)}
    />
  );
}
