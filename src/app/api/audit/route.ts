import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("audit:view");
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const entity = searchParams.get("entity")?.trim() ?? "";
    const action = searchParams.get("action")?.trim() ?? "";
    const query = searchParams.get("q")?.trim() ?? "";

    const rawPage = Number(searchParams.get("page") ?? "1");
    const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

    const rawPageSize = Number(searchParams.get("pageSize") ?? "40");
    const pageSize =
      Number.isInteger(rawPageSize) && rawPageSize > 0
        ? Math.min(100, rawPageSize)
        : 40;

    const where: Prisma.AuditLogWhereInput = {};
    if (entity && entity !== "all") {
      where.entity = entity;
    }
    if (action && action !== "all") {
      where.action = action;
    }
    if (query) {
      where.OR = [
        { userName: { contains: query, mode: "insensitive" } },
        { userEmail: { contains: query, mode: "insensitive" } },
        { summary: { contains: query, mode: "insensitive" } },
        { entityId: { contains: query, mode: "insensitive" } },
      ];
    }

    const now = new Date();
    const [logs, total, activeSessions, expiredSessions, blockedLoginKeys] =
      await Promise.all([
        prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.auditLog.count({ where }),
        prisma.session.count({ where: { expiresAt: { gt: now } } }),
        prisma.session.count({ where: { expiresAt: { lte: now } } }),
        prisma.loginAttempt.count({ where: { blockedUntil: { gt: now } } }),
      ]);

    return NextResponse.json({
      logs: logs.map((item) => ({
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
      })),
      total,
      page,
      pageSize,
      stats: {
        activeSessions,
        expiredSessions,
        blockedLoginKeys,
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar os registros de auditoria."
    );
  }
}
