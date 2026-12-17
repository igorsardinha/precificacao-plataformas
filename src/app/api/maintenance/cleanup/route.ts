import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import {
  cleanupExpiredAuthRecords,
  isValidCronAuthorization,
} from "@/lib/maintenance";
import { getSystemParameters } from "@/lib/system-parameters";

export const dynamic = "force-dynamic";

async function runMaintenance(request: Request) {
  try {
    const cronAuthorized = isValidCronAuthorization(
      request.headers.get("authorization"),
      process.env.CRON_SECRET
    );

    let actorUserId: string | null = null;
    let actorName = "Agendamento Automático";
    let actorEmail: string | null = null;

    if (!cronAuthorized) {
      const auth = await requireApiPermission("audit:view");
      if (auth.response) return auth.response;
      actorUserId = auth.user.id;
      actorName = auth.user.name;
      actorEmail = auth.user.email;
    }

    const sysParams = await getSystemParameters();
    const result = await cleanupExpiredAuthRecords(
      new Date(),
      sysParams.auditRetentionDays
    );

    await recordAuditLog({
      userId: actorUserId,
      userName: actorName,
      userEmail: actorEmail,
      action: "CLEANUP",
      entity: "maintenance",
      summary: `Limpeza concluída: ${result.deletedSessions} sessão(ões), ${result.deletedLoginAttempts} tentativa(s) de login e ${result.deletedAuditLogs} log(s) antigo(s) removido(s).`,
      details: { ...result, trigger: cronAuthorized ? "cron" : "manual" },
      request,
    });

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível executar a limpeza de manutenção."
    );
  }
}

export async function POST(request: Request) {
  return runMaintenance(request);
}

export async function GET(request: Request) {
  return runMaintenance(request);
}
