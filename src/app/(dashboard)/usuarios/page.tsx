import { AccessDenied } from "@/components/ui/AccessDenied";
import { UsersClient } from "@/components/users/UsersClient";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function UsuariosPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "users:view")) {
    return (
      <AccessDenied
        title="Acesso restrito a Usuários"
        description="Seu perfil não possui permissão para gerenciar usuários do sistema."
      />
    );
  }

  const [users, roles] = await Promise.all([
    prisma.user.findMany({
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
    }),
    prisma.role.findMany({
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        slug: true,
      },
    }),
  ]);

  return (
    <UsersClient
      initialUsers={users.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt.toISOString(),
      }))}
      roles={roles}
      currentUserId={user.id}
      canCreate={hasPermission(user.permissions, "users:create")}
      canEdit={hasPermission(user.permissions, "users:edit")}
      canDelete={hasPermission(user.permissions, "users:delete")}
    />
  );
}
