import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { getCurrentSessionTokenHash, requireApiPermission } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { changePasswordSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission();
    if (auth.response) return auth.response;

    const body = await request.json();
    const {
      currentPassword,
      newPassword,
      revokeOtherSessions,
    } = changePasswordSchema.parse(body);

    const dbUser = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, passwordHash: true },
    });

    if (!dbUser || !verifyPassword(currentPassword, dbUser.passwordHash)) {
      return NextResponse.json(
        { error: "A senha atual informada está incorreta." },
        { status: 400 }
      );
    }

    const currentTokenHash = await getCurrentSessionTokenHash();
    let revokedSessions = 0;

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.user.id },
        data: {
          passwordHash: hashPassword(newPassword),
          usesDefaultPassword: false,
        },
      });

      if (revokeOtherSessions) {
        const deleted = await tx.session.deleteMany({
          where: {
            userId: auth.user.id,
            ...(currentTokenHash ? { tokenHash: { not: currentTokenHash } } : {}),
          },
        });
        revokedSessions = deleted.count;
      }
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "PASSWORD_CHANGE",
      entity: "auth",
      entityId: auth.user.id,
      summary: `Alterou a própria senha (${revokedSessions} outra(s) sessão(ões) encerrada(s)).`,
      details: { revokeOtherSessions, revokedSessions },
      request,
    });

    return NextResponse.json({
      ok: true,
      revokedSessions,
      usesDefaultPassword: false,
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível alterar a senha.");
  }
}
