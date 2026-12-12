import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { ensureCatalogPermissionsSynced } from "@/lib/permission-sync";
import { prisma } from "@/lib/prisma";
import { roleSchema, slugify } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const ADMIN_ESSENTIAL_PERMISSIONS = [
  "roles:view",
  "roles:edit",
  "users:view",
  "users:edit",
];

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("roles:edit");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const existing = await prisma.role.findUnique({
      where: { id },
      select: { id: true, slug: true, isSystem: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Perfil não encontrado." },
        { status: 404 }
      );
    }

    const body = await request.json();
    const data = roleSchema.parse(body);

    const permissionCodeSet = new Set(data.permissionCodes);
    if (existing.slug === "admin") {
      const missingEssential = ADMIN_ESSENTIAL_PERMISSIONS.filter(
        (code) => !permissionCodeSet.has(code)
      );
      if (missingEssential.length > 0) {
        return NextResponse.json(
          {
            error:
              "O perfil Administrador deve manter as permissões essenciais de visualização e edição de usuários e perfis.",
          },
          { status: 400 }
        );
      }
    }

    await ensureCatalogPermissionsSynced();

    const permissions = permissionCodeSet.size
      ? await prisma.permission.findMany({
          where: { code: { in: Array.from(permissionCodeSet) } },
          select: { id: true },
        })
      : [];

    const nextSlug = existing.isSystem
      ? existing.slug
      : data.slug || slugify(data.name) || existing.slug;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });

      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map((p) => ({
            roleId: id,
            permissionId: p.id,
          })),
        });
      }

      return tx.role.update({
        where: { id },
        data: {
          name: data.name,
          slug: nextSlug,
          description: data.description,
        },
        include: {
          _count: { select: { users: true } },
          permissions: {
            include: { permission: { select: { code: true } } },
          },
        },
      });
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "role",
      entityId: updated.id,
      summary: `Atualizou perfil ${updated.name} (${updated.permissions.length} permissões).`,
      details: { permissionCount: updated.permissions.length },
      request,
    });

    return NextResponse.json({
      role: {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        description: updated.description,
        isSystem: updated.isSystem,
        userCount: updated._count.users,
        permissionCodes: updated.permissions.map((rp) => rp.permission.code),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar o perfil.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("roles:delete");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const role = await prisma.role.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    });

    if (!role) {
      return NextResponse.json(
        { error: "Perfil não encontrado." },
        { status: 404 }
      );
    }

    if (role.isSystem) {
      return NextResponse.json(
        { error: "Perfis padrão do sistema não podem ser excluídos." },
        { status: 409 }
      );
    }

    if (role._count.users > 0) {
      return NextResponse.json(
        {
          error: `Existem ${role._count.users} usuário(s) vinculados a este perfil. Reatribua-os antes de excluir.`,
        },
        { status: 409 }
      );
    }

    const deleted = await prisma.role.delete({
      where: { id },
      select: { id: true, name: true },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "role",
      entityId: deleted.id,
      summary: `Excluiu perfil ${deleted.name}.`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir o perfil.");
  }
}
