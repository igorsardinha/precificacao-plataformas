import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializePlatform } from "@/lib/serializers";
import { platformUpdateSchema, slugify } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsePlatformId(rawId: string): number | null {
  const parsed = Number(rawId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("platforms:edit");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const platformId = parsePlatformId(id);
    if (!platformId) {
      return NextResponse.json(
        { error: "ID de plataforma inválido." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const data = platformUpdateSchema.parse(body);

    const updateData: Record<string, unknown> = { ...data };
    if (data.slug === undefined && data.name !== undefined && body.slug === "") {
      updateData.slug = slugify(data.name);
    }

    const updated = await prisma.platform.update({
      where: { id: platformId },
      data: updateData,
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "platform",
      entityId: updated.id,
      summary: `Atualizou plataforma ${updated.name}.`,
      details: { slug: updated.slug, active: updated.active, commissionRate: Number(updated.commissionRate) },
      request,
    });

    return NextResponse.json({ platform: serializePlatform(updated) });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar a plataforma.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("platforms:delete");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const platformId = parsePlatformId(id);
    if (!platformId) {
      return NextResponse.json(
        { error: "ID de plataforma inválido." },
        { status: 400 }
      );
    }

    const deletedPlatform = await prisma.platform.delete({
      where: { id: platformId },
      select: { id: true, name: true },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "platform",
      entityId: deletedPlatform.id,
      summary: `Excluiu plataforma ${deletedPlatform.name}.`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir a plataforma.");
  }
}
