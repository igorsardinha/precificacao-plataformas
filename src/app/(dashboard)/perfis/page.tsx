import { RolesClient } from "@/components/roles/RolesClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { ensureCatalogPermissionsSynced } from "@/lib/permission-sync";
import { PERMISSION_CATALOG, hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function PerfisPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "roles:view")) {
    return (
      <AccessDenied
        title="Acesso restrito a Perfis e Permissões"
        description="Seu perfil não possui permissão para visualizar ou configurar perfis de acesso."
      />
    );
  }

  await ensureCatalogPermissionsSynced();

  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      include: {
        _count: { select: { users: true } },
        permissions: {
          include: {
            permission: { select: { code: true } },
          },
        },
      },
    }),
    prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { code: "asc" }],
    }),
  ]);

  const catalogOrder = new Map<string, number>(
    PERMISSION_CATALOG.map((item, index) => [item.code, index])
  );
  const sortedPermissions = [...permissions].sort((a, b) => {
    const orderA = catalogOrder.get(a.code) ?? Number.MAX_SAFE_INTEGER;
    const orderB = catalogOrder.get(b.code) ?? Number.MAX_SAFE_INTEGER;
    return orderA - orderB;
  });

  return (
    <RolesClient
      initialRoles={roles.map((role) => ({
        id: role.id,
        name: role.name,
        slug: role.slug,
        description: role.description,
        isSystem: role.isSystem,
        userCount: role._count.users,
        permissionCodes: role.permissions.map((rp) => rp.permission.code),
        createdAt: role.createdAt.toISOString(),
        updatedAt: role.updatedAt.toISOString(),
      }))}
      permissions={sortedPermissions}
      canCreate={hasPermission(user.permissions, "roles:create")}
      canEdit={hasPermission(user.permissions, "roles:edit")}
      canDelete={hasPermission(user.permissions, "roles:delete")}
    />
  );
}
