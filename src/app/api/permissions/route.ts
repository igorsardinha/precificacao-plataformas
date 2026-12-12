import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { ensureCatalogPermissionsSynced } from "@/lib/permission-sync";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const auth = await requireApiPermission("roles:view");
    if (auth.response) return auth.response;

    await ensureCatalogPermissionsSynced();

    const permissions = await prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { code: "asc" }],
    });

    return NextResponse.json({ permissions });
  } catch (error) {
    return handleApiError(error, "Não foi possível listar as permissões.");
  }
}
