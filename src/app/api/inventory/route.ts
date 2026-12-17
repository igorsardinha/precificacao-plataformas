import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { loadInventorySnapshot } from "@/lib/inventory-server";
import { getSystemParameters } from "@/lib/system-parameters";

export async function GET(request: Request) {
  try {
    const auth = await requireApiPermission("inventory:view");
    if (auth.response) return auth.response;

    const sysParams = await getSystemParameters();
    if (!sysParams.enableInventoryManagement) {
      return NextResponse.json({
        enabled: false,
        warehouses: [],
        balances: [],
        movements: [],
        summaries: [],
      });
    }

    const { searchParams } = new URL(request.url);
    const warehouseIdParam = Number(searchParams.get("warehouseId"));
    const warehouseId =
      Number.isInteger(warehouseIdParam) && warehouseIdParam > 0
        ? warehouseIdParam
        : null;

    const snapshot = await loadInventorySnapshot(warehouseId);
    return NextResponse.json({
      enabled: true,
      ...snapshot,
    });
  } catch (error) {
    return handleApiError(error, "Não foi possível carregar o estoque.");
  }
}
