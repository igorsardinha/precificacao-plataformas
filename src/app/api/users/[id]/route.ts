import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { userUpdateSchema } from "@/lib/validators";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("users:edit");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    const body = await request.json();
    const data = userUpdateSchema.parse(body);

    if (id === auth.user.id && data.active === false) {
      return NextResponse.json(
        { error: "Você não pode desativar o seu próprio usuário." },
        { status: 400 }
      );
    }

    if (data.roleId) {
      const roleExists = await prisma.role.findUnique({
        where: { id: data.roleId },
        select: { id: true },
      });
      if (!roleExists) {
        return NextResponse.json(
          { error: "Perfil de acesso não encontrado." },
          { status: 400 }
        );
      }
    }

    const updateData: {
      name?: string;
      email?: string;
      passwordHash?: string;
      usesDefaultPassword?: boolean;
      roleId?: string;
      active?: boolean;
    } = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.password !== undefined) {
      updateData.passwordHash = hashPassword(data.password);
      updateData.usesDefaultPassword = false;
    }
    if (data.roleId !== undefined) updateData.roleId = data.roleId;
    if (data.active !== undefined) updateData.active = data.active;

    const user = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        roleId: true,
        createdAt: true,
        updatedAt: true,
        role: {
          select: {
            id: true,
            name: true,
            slug: true,
            isSystem: true,
          },
        },
      },
    });

    if (data.active === false) {
      await prisma.session.deleteMany({ where: { userId: id } });
    }

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "user",
      entityId: user.id,
      summary: `Atualizou usuário ${user.name} (${user.email}).`,
      details: {
        roleName: user.role.name,
        active: user.active,
        passwordReset: data.password !== undefined,
      },
      request,
    });

    return NextResponse.json({
      user: {
        ...user,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível atualizar o usuário.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const auth = await requireApiPermission("users:delete");
    if (auth.response) return auth.response;

    const { id } = await context.params;
    if (id === auth.user.id) {
      return NextResponse.json(
        { error: "Você não pode excluir o seu próprio usuário." },
        { status: 400 }
      );
    }

    const deletedUser = await prisma.user.delete({
      where: { id },
      select: { id: true, name: true, email: true },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "DELETE",
      entity: "user",
      entityId: deletedUser.id,
      summary: `Excluiu usuário ${deletedUser.name} (${deletedUser.email}).`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível excluir o usuário.");
  }
}
