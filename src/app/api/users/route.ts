import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { userCreateSchema } from "@/lib/validators";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("users:view");
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() ?? "";

    const where: Prisma.UserWhereInput = query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
          ],
        }
      : {};

    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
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

    return NextResponse.json({
      users: users.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível listar os usuários.");
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("users:create");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = userCreateSchema.parse(body);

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

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash: hashPassword(data.password),
        roleId: data.roleId,
        active: data.active,
      },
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

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "user",
      entityId: user.id,
      summary: `Criou usuário ${user.name} (${user.email}) com perfil ${user.role.name}.`,
      details: { targetEmail: user.email, roleName: user.role.name, active: user.active },
      request,
    });

    return NextResponse.json(
      {
        user: {
          ...user,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível criar o usuário.");
  }
}
