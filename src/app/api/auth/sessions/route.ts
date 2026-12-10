import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { getCurrentSessionTokenHash, requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(request: Request) {
  try {
    const auth = await requireApiPermission();
    if (auth.response) return auth.response;

    const currentTokenHash = await getCurrentSessionTokenHash();
    const deleted = await prisma.session.deleteMany({
      where: {
        userId: auth.user.id,
        ...(currentTokenHash ? { tokenHash: { not: currentTokenHash } } : {}),
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "auth",
      entityId: auth.user.id,
      summary: `Encerrou ${deleted.count} outra(s) sessão(ões) ativa(s).`,
      details: { revokedCount: deleted.count },
      request,
    });

    return NextResponse.json({
      ok: true,
      revokedCount: deleted.count,
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível encerrar as outras sessões.");
  }
}
