import { notFound } from "next/navigation";
import { ShippingTablesClient } from "@/components/platforms/ShippingTablesClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  serializePlatform,
  serializeProduct,
  serializeShippingTable,
} from "@/lib/serializers";
import { getSystemParameters } from "@/lib/system-parameters";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function PlataformaFretePage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "shipping:view")) {
    return (
      <AccessDenied
        title="Acesso restrito a Custos de Frete"
        description="Seu perfil não possui permissão para visualizar os custos de frete das plataformas."
      />
    );
  }

  const { id } = await params;
  const platformId = Number(id);
  if (!Number.isInteger(platformId) || platformId <= 0) {
    notFound();
  }

  const [platform, tables, products, otherTablesRaw, systemParameters] =
    await Promise.all([
    prisma.platform.findUnique({
      where: { id: platformId },
    }),
    prisma.shippingTable.findMany({
      where: { platformId },
      orderBy: [{ active: "desc" }, { id: "asc" }],
      include: {
        rules: {
          orderBy: [{ weightMinKg: "asc" }, { priceMin: "asc" }],
        },
      },
    }),
    prisma.product.findMany({
      orderBy: { name: "asc" },
    }),
    prisma.shippingTable.findMany({
      where: { platformId: { not: platformId } },
      orderBy: [{ platform: { name: "asc" } }, { name: "asc" }],
      include: {
        platform: {
          select: { id: true, name: true, color: true, active: true },
        },
        _count: {
          select: { rules: true },
        },
      },
    }),
    getSystemParameters(),
  ]);

  if (!platform) {
    notFound();
  }

  const otherPlatformsTables = otherTablesRaw.map((item) => ({
    id: item.id,
    name: item.name,
    shippingType: item.shippingType,
    active: item.active,
    rulesCount: item._count.rules,
    platformId: item.platform.id,
    platformName: item.platform.name,
    platformColor: item.platform.color,
  }));

  return (
    <ShippingTablesClient
      platform={serializePlatform(platform)}
      initialTables={tables.map(serializeShippingTable)}
      otherPlatformsTables={otherPlatformsTables}
      products={products.map(serializeProduct)}
      systemParameters={systemParameters}
      canEdit={hasPermission(user.permissions, "shipping:manage")}
    />
  );
}
