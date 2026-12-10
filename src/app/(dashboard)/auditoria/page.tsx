import { AuditLogsClient, type AuditLogRow } from "@/components/audit/AuditLogsClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function AuditoriaPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "audit:view")) {
    return (
      <AccessDenied
        title="Acesso restrito à Auditoria"
        description="Seu perfil não possui permissão para consultar registros de auditoria e manutenção do sistema."
      />
    );
  }

  const now = new Date();
  const pageSize = 40;

  let logs: AuditLogRow[] = [];
  let total = 0;
  let activeSessions = 0;
  let expiredSessions = 0;
  let blockedLoginKeys = 0;

  try {
    const [logsRaw, totalCount, activeSess, expiredSess, blockedKeys] =
      await Promise.all([
        prisma.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: pageSize,
        }),
        prisma.auditLog.count(),
        prisma.session.count({ where: { expiresAt: { gt: now } } }),
        prisma.session.count({ where: { expiresAt: { lte: now } } }),
        prisma.loginAttempt.count({ where: { blockedUntil: { gt: now } } }),
      ]);

    logs = logsRaw.map((item) => ({
      id: item.id,
      userId: item.userId,
      userName: item.userName,
      userEmail: item.userEmail,
      action: item.action,
      entity: item.entity,
      entityId: item.entityId,
      summary: item.summary,
      details: item.details,
      ipAddress: item.ipAddress,
      createdAt: item.createdAt.toISOString(),
    }));
    total = totalCount;
    activeSessions = activeSess;
    expiredSessions = expiredSess;
    blockedLoginKeys = blockedKeys;
  } catch {
    // Mantém página carregável caso a migração do banco ainda esteja pendente
  }

  return (
    <AuditLogsClient
      initialLogs={logs}
      initialTotal={total}
      initialStats={{
        activeSessions,
        expiredSessions,
        blockedLoginKeys,
      }}
    />
  );
}
