import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { extractRequestIp, recordAuditLog } from "@/lib/audit";
import { createSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import {
  checkLoginRateLimit,
  clearLoginAttempts,
  registerFailedLoginAttempt,
} from "@/lib/rate-limit";
import { getSystemParameters } from "@/lib/system-parameters";
import { loginSchema } from "@/lib/validators";

function formatRetryWaitMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Muitas tentativas de login. Aguarde ${minutes} minuto(s) e tente novamente.`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password } = loginSchema.parse(body);
    const ipAddress = extractRequestIp(request);

    const limit = await checkLoginRateLimit(email, ipAddress);
    if (!limit.allowed) {
      await recordAuditLog({
        userName: email,
        userEmail: email,
        action: "LOGIN_FAILED",
        entity: "auth",
        summary: "Tentativa de login bloqueada por excesso de falhas.",
        details: { reason: "rate_limit", retryAfterSeconds: limit.retryAfterSeconds },
        ipAddress,
      });

      return NextResponse.json(
        { error: formatRetryWaitMessage(limit.retryAfterSeconds) },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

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
      const failure = await registerFailedLoginAttempt(email, ipAddress);

      await recordAuditLog({
        userId: user?.id ?? null,
        userName: user?.name ?? email,
        userEmail: email,
        action: "LOGIN_FAILED",
        entity: "auth",
        entityId: user?.id ?? null,
        summary: failure.blocked
          ? "Credenciais inválidas; limite atingido e login temporariamente bloqueado."
          : "Tentativa de login com e-mail ou senha inválidos.",
        details: { blocked: failure.blocked },
        ipAddress,
      });

      if (failure.blocked) {
        return NextResponse.json(
          { error: formatRetryWaitMessage(failure.retryAfterSeconds) },
          {
            status: 429,
            headers: { "Retry-After": String(failure.retryAfterSeconds) },
          }
        );
      }

      return NextResponse.json(
        { error: "E-mail ou senha inválidos." },
        { status: 401 }
      );
    }

    if (!user.active) {
      await registerFailedLoginAttempt(email, ipAddress);
      await recordAuditLog({
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        action: "LOGIN_FAILED",
        entity: "auth",
        entityId: user.id,
        summary: "Tentativa de login em conta inativa.",
        ipAddress,
      });

      return NextResponse.json(
        { error: "Usuário inativo. Entre em contato com o administrador." },
        { status: 403 }
      );
    }

    const sysParams = await getSystemParameters();
    await clearLoginAttempts(email);
    await createSession(user.id, sysParams.sessionExpirationDays);

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      action: "LOGIN",
      entity: "auth",
      entityId: user.id,
      summary: "Login realizado com sucesso.",
      ipAddress,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        active: user.active,
        usesDefaultPassword: user.usesDefaultPassword,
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
