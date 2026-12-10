import { ProductsClient } from "@/components/products/ProductsClient";
import { AccessDenied } from "@/components/ui/AccessDenied";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";

export default async function ProdutosPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!hasPermission(user.permissions, "products:view")) {
    return (
      <AccessDenied
        title="Acesso restrito a Produtos"
        description="Seu perfil não possui permissão para visualizar o catálogo de produtos."
      />
    );
  }

  const products = await prisma.product.findMany({
    orderBy: { id: "desc" },
    include: {
      specialNegotiations: {
        where: { active: true },
        orderBy: { updatedAt: "desc" },
        select: {
          purchasePrice: true,
          active: true,
          validFrom: true,
          validUntil: true,
        },
      },
      kitItems: {
        orderBy: { id: "asc" },
        include: {
          componentProduct: {
            include: {
              specialNegotiations: {
                where: { active: true },
                orderBy: { updatedAt: "desc" },
                select: {
                  purchasePrice: true,
                  active: true,
                  validFrom: true,
                  validUntil: true,
                },
              },
            },
          },
        },
      },
      _count: {
        select: { includedInKits: true },
      },
    },
  });

  return (
    <ProductsClient
      initialProducts={products.map(serializeProduct)}
      canCreate={hasPermission(user.permissions, "products:create")}
      canEdit={hasPermission(user.permissions, "products:edit")}
      canDelete={hasPermission(user.permissions, "products:delete")}
      canImport={hasPermission(user.permissions, "products:import")}
    />
  );
}
