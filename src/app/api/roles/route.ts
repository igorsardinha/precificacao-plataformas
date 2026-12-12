import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { ensureCatalogPermissionsSynced } from "@/lib/permission-sync";
import { prisma } from "@/lib/prisma";
import { roleSchema, slugify } from "@/lib/validators";

export async function GET() {
  try {
    const auth = await requireApiPermission([
      "roles:view",
      "users:create",
      "users:edit",
    ]);
    if (auth.response) return auth.response;

    const roles = await prisma.role.findMany({
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      include: {
        _count: {
          select: { users: true },
        },
        permissions: {
          include: {
            permission: {
              select: { code: true },
            },
          },
        },
      },
    });

    return NextResponse.json({
      roles: roles.map((role) => ({
        id: role.id,
        name: role.name,
        slug: role.slug,
        description: role.description,
        isSystem: role.isSystem,
        userCount: role._count.users,
        permissionCodes: role.permissions.map((rp) => rp.permission.code),
        createdAt: role.createdAt.toISOString(),
        updatedAt: role.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível listar os perfis.");
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("roles:create");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = roleSchema.parse(body);
    const resolvedSlug = data.slug || slugify(data.name);

    if (!resolvedSlug) {
      return NextResponse.json(
        { error: "Não foi possível gerar um identificador válido para o perfil." },
        { status: 400 }
      );
    }

    await ensureCatalogPermissionsSynced();

    const permissions = data.permissionCodes.length
      ? await prisma.permission.findMany({
          where: { code: { in: data.permissionCodes } },
          select: { id: true, code: true },
        })
      : [];

    const role = await prisma.role.create({
      data: {
        name: data.name,
        slug: resolvedSlug,
        description: data.description,
        isSystem: false,
        permissions: {
          create: permissions.map((p) => ({
            permissionId: p.id,
          })),
        },
      },
      include: {
        _count: { select: { users: true } },
        permissions: {
          include: { permission: { select: { code: true } } },
        },
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "role",
      entityId: role.id,
      summary: `Criou perfil ${role.name} (${role.permissions.length} permissões).`,
      details: { permissionCount: role.permissions.length },
      request,
    });

    return NextResponse.json(
      {
        role: {
          id: role.id,
          name: role.name,
          slug: role.slug,
          description: role.description,
          isSystem: role.isSystem,
          userCount: role._count.users,
          permissionCodes: role.permissions.map((rp) => rp.permission.code),
          createdAt: role.createdAt.toISOString(),
          updatedAt: role.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível criar o perfil.");
  }
}
