import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { cache } from "react";
import { isSessionCookieSecure } from "./cookie-config";
import { prisma } from "./prisma";
import {
  ALL_PERMISSION_CODES,
  hasAnyPermission,
  hasPermission,
  type PermissionCode,
} from "./permissions";

export const SESSION_COOKIE_NAME = "precificacao_session";
const SESSION_TTL_DAYS = 7;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  active: boolean;
  usesDefaultPassword: boolean;
  role: {
    id: string;
    name: string;
    slug: string;
    isSystem: boolean;
  };
  permissions: PermissionCode[];
}

export async function getCurrentSessionTokenHash(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return hashToken(token);
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  userId: string,
  ttlDays = SESSION_TTL_DAYS
): Promise<void> {
  const safeDays = Math.max(
    1,
    Math.min(90, Math.round(Number(ttlDays) || SESSION_TTL_DAYS))
  );
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isSessionCookieSecure(),
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    const tokenHash = hashToken(token);
    await prisma.session.deleteMany({
      where: { tokenHash },
    });
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isSessionCookieSecure(),
    expires: new Date(0),
  });
}

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const tokenHash = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          active: true,
          usesDefaultPassword: true,
          role: {
            select: {
              id: true,
              name: true,
              slug: true,
              isSystem: true,
              permissions: {
                select: {
                  permission: {
                    select: { code: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  if (session.expiresAt <= new Date() || !session.user.active) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  const assignedPermissions = session.user.role.permissions.map(
    (rp) => rp.permission.code as PermissionCode
  );
  const permissions =
    session.user.role.slug === "admin" && session.user.role.isSystem
      ? Array.from(new Set([...assignedPermissions, ...ALL_PERMISSION_CODES]))
      : assignedPermissions;

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    active: session.user.active,
    usesDefaultPassword: session.user.usesDefaultPassword,
    role: {
      id: session.user.role.id,
      name: session.user.role.name,
      slug: session.user.role.slug,
      isSystem: session.user.role.isSystem,
    },
    permissions,
  };
});

export async function requireApiPermission(
  required?: PermissionCode | PermissionCode[]
): Promise<
  | { user: AuthUser; response?: never }
  | { user?: never; response: NextResponse }
> {
  const user = await getCurrentUser();

  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Sessão expirada ou não autenticada." },
        { status: 401 }
      ),
    };
  }

  if (required) {
    const allowed = Array.isArray(required)
      ? hasAnyPermission(user.permissions, required)
      : hasPermission(user.permissions, required);

    if (!allowed) {
      return {
        response: NextResponse.json(
          { error: "Você não possui permissão para realizar esta ação." },
          { status: 403 }
        ),
      };
    }
  }

  return { user };
}
