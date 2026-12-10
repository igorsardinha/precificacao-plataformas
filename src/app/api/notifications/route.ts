import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { getHeaderNotificationsForUser } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireApiPermission();
    if (auth.response) return auth.response;

    const notifications = await getHeaderNotificationsForUser(auth.user);
    return NextResponse.json({
      notifications,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível carregar as notificações.");
  }
}
