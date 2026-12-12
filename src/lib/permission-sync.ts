import { PERMISSION_CATALOG } from "./permissions";
import { prisma } from "./prisma";

/**
 * Garante que todas as permissões definidas no catálogo do código existam no banco
 * (útil quando novas telas são implantadas sem rodar `prisma db seed` novamente),
 * vinculando permissões recém-criadas automaticamente ao perfil Administrador.
 */
export async function ensureCatalogPermissionsSynced(): Promise<void> {
  try {
    const existing = await prisma.permission.findMany({
      select: { id: true, code: true },
    });
    const existingCodes = new Set(existing.map((p) => p.code));
    const missingItems = PERMISSION_CATALOG.filter(
      (item) => !existingCodes.has(item.code)
    );

    if (missingItems.length === 0) {
      return;
    }

    const createdIds: string[] = [];
    for (const item of missingItems) {
      const saved = await prisma.permission.upsert({
        where: { code: item.code },
        update: {
          name: item.name,
          module: item.module,
          description: item.description,
        },
        create: {
          code: item.code,
          name: item.name,
          module: item.module,
          description: item.description,
        },
        select: { id: true },
      });
      createdIds.push(saved.id);
    }

    const adminRole = await prisma.role.findFirst({
      where: { slug: "admin", isSystem: true },
      select: { id: true },
    });

    if (adminRole && createdIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: createdIds.map((permissionId) => ({
          roleId: adminRole.id,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }
  } catch (error) {
    console.error("Permission catalog sync fallback:", error);
  }
}
