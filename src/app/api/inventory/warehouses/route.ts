import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { normalizeWarehouseType } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { getSystemParameters } from "@/lib/system-parameters";
import { slugify, warehouseCreateSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("inventory:manage");
    if (auth.response) return auth.response;

    const sysParams = await getSystemParameters();
    if (!sysParams.enableInventoryManagement) {
      return NextResponse.json(
        {
          error:
            "A Gestão de Estoque está desativada nos Parâmetros do Sistema.",
        },
        { status: 400 }
      );
    }

    const body = await request.json();
    const data = warehouseCreateSchema.parse(body);
    const resolvedSlug = data.slug || slugify(data.name);

    if (!resolvedSlug) {
      return NextResponse.json(
        { error: "Não foi possível gerar um identificador para o depósito." },
        { status: 400 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.warehouse.updateMany({
          data: { isDefault: false },
        });
      }
      return tx.warehouse.create({
        data: {
          name: data.name,
          slug: resolvedSlug,
          type: data.type,
          isDefault: data.isDefault,
          active: data.active,
          notes: data.notes ?? null,
        },
      });
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "inventory",
      entityId: created.id,
      summary: `Criou depósito "${created.name}" (${created.type}).`,
      details: { slug: created.slug, type: created.type },
      request,
    });

    return NextResponse.json(
      {
        warehouse: {
          id: created.id,
          name: created.name,
          slug: created.slug,
          type: normalizeWarehouseType(created.type),
          isDefault: created.isDefault,
          active: created.active,
          notes: created.notes,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível criar o depósito.");
  }
}
