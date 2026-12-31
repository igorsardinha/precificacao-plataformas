import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { normalizeStockCountStatus } from "@/lib/stock-count";
import {
  resolveStockCountByToken,
  serializeStockCountItem,
} from "@/lib/stock-count-server";
import { getSystemParameters } from "@/lib/system-parameters";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const sysParams = await getSystemParameters();
    if (!sysParams.enableInventoryManagement) {
      return NextResponse.json(
        { error: "A Gestão de Estoque está desativada no sistema." },
        { status: 400 }
      );
    }

    const { token } = await context.params;
    const session = await resolveStockCountByToken(token);

    if (!session) {
      return NextResponse.json(
        { error: "Link de contagem inválido ou não encontrado." },
        { status: 404 }
      );
    }

    const status = normalizeStockCountStatus(session.status);
    const isExpired = session.expiresAt <= new Date();

    if (status === "cancelled" || (status === "open" && isExpired)) {
      return NextResponse.json(
        {
          error:
            status === "cancelled"
              ? "Esta contagem foi cancelada no sistema web."
              : "O QR Code desta contagem expirou. Gere um novo no sistema web.",
          status,
          isExpired,
        },
        { status: 410 }
      );
    }

    return NextResponse.json({
      session: {
        id: session.id,
        title: session.title,
        warehouseName: session.warehouse.name,
        status,
        expiresAt: session.expiresAt.toISOString(),
        startedAt: session.startedAt?.toISOString() ?? null,
        finishedAt: session.finishedAt?.toISOString() ?? null,
      },
      items: session.items.map(serializeStockCountItem),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar os dados da contagem mobile."
    );
  }
}
