import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { createSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = loginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "E-mail ou senha inválidos." },
        { status: 401 }
      );
    }

    if (!user.active) {
      return NextResponse.json(
        { error: "Usuário inativo. Entre em contato com o administrador." },
        { status: 403 }
      );
    }

    await createSession(user.id);

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        active: user.active,
        role: {
          id: user.role.id,
          name: user.role.name,
          slug: user.role.slug,
          isSystem: user.role.isSystem,
        },
        permissions: user.role.permissions.map((rp) => rp.permission.code),
      },
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível realizar o login.");
  }
}
