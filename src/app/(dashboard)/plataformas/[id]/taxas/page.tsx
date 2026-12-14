import { notFound } from "next/navigation";
import { FeeTablesClient } from "@/components/platforms/FeeTablesClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { serializeFeeTable, serializePlatform } from "@/lib/serializers";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function PlataformaTaxasPage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "platforms:view")) {
    return (
      <AccessDenied
        title="Acesso restrito a Taxas Variáveis"
        description="Seu perfil não possui permissão para visualizar as tabelas de taxas das plataformas."
      />
    );
  }

  const { id } = await params;
  const platformId = Number(id);
  if (!Number.isInteger(platformId) || platformId <= 0) {
    notFound();
  }

  const [platform, tables] = await Promise.all([
    prisma.platform.findUnique({
      where: { id: platformId },
    }),
    prisma.feeTable.findMany({
      where: { platformId },
      orderBy: [{ active: "desc" }, { id: "asc" }],
      include: {
        rules: {
          orderBy: { priceMin: "asc" },
        },
      },
    }),
  ]);

  if (!platform) {
    notFound();
  }

  return (
    <FeeTablesClient
      platform={serializePlatform(platform)}
      initialTables={tables.map(serializeFeeTable)}
      canEdit={hasPermission(user.permissions, "platforms:edit")}
    />
  );
}
