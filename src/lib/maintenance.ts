import crypto from "node:crypto";
import { prisma } from "./prisma";

const DEFAULT_AUDIT_RETENTION_DAYS = 180;

export function isValidCronAuthorization(
  authHeader: string | null,
  cronSecret: string | undefined
): boolean {
  if (!authHeader || !cronSecret) return false;
  const trimmedSecret = cronSecret.trim();
  if (!trimmedSecret) return false;

  const expected = `Bearer ${trimmedSecret}`;
  const actualBuf = Buffer.from(authHeader);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export interface MaintenanceCleanupResult {
  deletedSessions: number;
  deletedLoginAttempts: number;
  deletedAuditLogs: number;
  executedAt: string;
}

export async function cleanupExpiredAuthRecords(
  now = new Date(),
  auditRetentionDays = DEFAULT_AUDIT_RETENTION_DAYS
): Promise<MaintenanceCleanupResult> {
  const loginAttemptCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const auditCutoff = new Date(
    now.getTime() - Math.max(30, auditRetentionDays) * 24 * 60 * 60 * 1000
  );

  const [sessionsRes, loginAttemptsRes, auditLogsRes] = await Promise.all([
    prisma.session.deleteMany({
      where: { expiresAt: { lte: now } },
    }),
    prisma.loginAttempt.deleteMany({
      where: {
        updatedAt: { lt: loginAttemptCutoff },
        OR: [{ blockedUntil: null }, { blockedUntil: { lte: now } }],
      },
    }),
    prisma.auditLog.deleteMany({
      where: { createdAt: { lt: auditCutoff } },
    }),
  ]);

  return {
    deletedSessions: sessionsRes.count,
    deletedLoginAttempts: loginAttemptsRes.count,
    deletedAuditLogs: auditLogsRes.count,
    executedAt: now.toISOString(),
  };
}
