import { PlatformsClient } from "@/components/platforms/PlatformsClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { serializePlatform } from "@/lib/serializers";

export default async function PlataformasPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "platforms:view")) {
    return (
      <AccessDenied
        title="Acesso restrito a Plataformas"
        description="Seu perfil não possui permissão para visualizar as plataformas cadastradas."
      />
    );
  }

  const platforms = await prisma.platform.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: {
      _count: {
        select: { shippingTables: true, feeTables: true },
      },
    },
  });

  return (
    <PlatformsClient
      initialPlatforms={platforms.map(serializePlatform)}
      canCreate={hasPermission(user.permissions, "platforms:create")}
      canEdit={hasPermission(user.permissions, "platforms:edit")}
      canDelete={hasPermission(user.permissions, "platforms:delete")}
      canViewShipping={hasPermission(user.permissions, "shipping:view")}
      canViewFees={hasPermission(user.permissions, "fees:view")}
    />
  );
}
