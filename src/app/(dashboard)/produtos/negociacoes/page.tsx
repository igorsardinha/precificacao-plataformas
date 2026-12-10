import { NegotiationsClient } from "@/components/products/NegotiationsClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { serializeSpecialNegotiation } from "@/lib/serializers";

export default async function NegociacoesEspeciaisPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "negotiations:view")) {
    return (
      <AccessDenied
        title="Acesso restrito a Condições Comerciais"
        description="Seu perfil não possui permissão para visualizar ou gerenciar condições comerciais de produtos."
      />
    );
  }

  const [negotiations, products] = await Promise.all([
    prisma.specialNegotiation.findMany({
      orderBy: [{ active: "desc" }, { updatedAt: "desc" }],
      include: {
        product: {
          select: { id: true, sku: true, ean: true, name: true, costPrice: true },
        },
      },
    }),
    prisma.product.findMany({
      orderBy: { name: "asc" },
      select: { id: true, sku: true, ean: true, name: true, costPrice: true },
    }),
  ]);

  return (
    <NegotiationsClient
      initialNegotiations={negotiations.map(serializeSpecialNegotiation)}
      products={products.map((p) => ({
        id: p.id,
        sku: p.sku,
        ean: p.ean,
        name: p.name,
        costPrice: Number(p.costPrice),
      }))}
      canCreate={hasPermission(user.permissions, "negotiations:create")}
      canEdit={hasPermission(user.permissions, "negotiations:edit")}
      canDelete={hasPermission(user.permissions, "negotiations:delete")}
      canImport={hasPermission(user.permissions, "negotiations:import")}
    />
  );
}
