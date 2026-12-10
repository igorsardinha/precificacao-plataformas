import { PricingTablesListClient } from "@/components/pricing/PricingTablesListClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  serializePlatform,
  serializePricingOption,
  serializePricingTable,
} from "@/lib/serializers";

export default async function PricingTablesListPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const canView =
    hasPermission(user.permissions, "pricing_tables:view") &&
    hasPermission(user.permissions, "products:view") &&
    hasPermission(user.permissions, "platforms:view");

  if (!canView) {
    return (
      <AccessDenied
        title="Acesso restrito a Tabelas Criadas"
        description="Seu perfil precisa ter permissão de Tabelas de Precificação, Produtos e Plataformas para visualizar as tabelas criadas."
      />
    );
  }

  const [pricingTables, platforms, tableTypes, pricingTypes] =
    await Promise.all([
      prisma.pricingTable.findMany({
        orderBy: { updatedAt: "desc" },
        include: {
          platform: {
            select: { id: true, name: true, slug: true, color: true },
          },
          shippingTable: {
            select: { id: true, name: true },
          },
          tableType: {
            select: { id: true, name: true },
          },
          pricingType: {
            select: { id: true, name: true },
          },
          createdBy: {
            select: { id: true, name: true },
          },
          _count: {
            select: { items: true },
          },
        },
      }),
      prisma.platform.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
      }),
      prisma.pricingTableType.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
        include: { _count: { select: { pricingTables: true } } },
      }),
      prisma.pricingType.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
        include: { _count: { select: { pricingTables: true } } },
      }),
    ]);

  return (
    <PricingTablesListClient
      initialTables={pricingTables.map(serializePricingTable)}
      platforms={platforms.map(serializePlatform)}
      tableTypes={tableTypes.map(serializePricingOption)}
      pricingTypes={pricingTypes.map(serializePricingOption)}
      canManage={hasAnyPermission(user.permissions, [
        "pricing_tables:edit",
        "pricing_tables:delete",
      ])}
    />
  );
}
