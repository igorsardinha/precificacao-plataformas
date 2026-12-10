import { PricingOptionsClient } from "@/components/pricing/PricingOptionsClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { serializePricingOption } from "@/lib/serializers";

export default async function PricingOptionsPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const canView = hasPermission(user.permissions, "pricing_options:view");

  if (!canView) {
    return (
      <AccessDenied
        title="Acesso restrito a Tipos de Precificação"
        description="Seu perfil precisa ter permissão de Tipos de Precificação para acessar esta tela."
      />
    );
  }

  const [tableTypes, pricingTypes] = await Promise.all([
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
    <PricingOptionsClient
      initialTableTypes={tableTypes.map(serializePricingOption)}
      initialPricingTypes={pricingTypes.map(serializePricingOption)}
      canManage={hasPermission(user.permissions, "pricing_options:manage")}
    />
  );
}
