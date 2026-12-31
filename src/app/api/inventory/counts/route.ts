import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto-tokens";
import { formatDatePtBr } from "@/lib/date-format";
import { prisma } from "@/lib/prisma";
import { generateStockCountToken } from "@/lib/stock-count";
import {
  loadStockCountSessions,
  resolveRequestOrigin,
  serializeStockCountSession,
  STOCK_COUNT_SESSION_INCLUDE,
} from "@/lib/stock-count-server";
import { getSystemParameters } from "@/lib/system-parameters";
import { stockCountCreateSchema } from "@/lib/validators";

export async function GET() {
  try {
    const auth = await requireApiPermission([
      "inventory:view",
      "inventory:count",
    ]);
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

    const sessions = await loadStockCountSessions();
    return NextResponse.json({ sessions });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível listar as sessões de contagem de estoque."
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("inventory:count");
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
    const data = stockCountCreateSchema.parse(body);

    const warehouse = await prisma.warehouse.findFirst({
      where: { id: data.warehouseId, active: true },
      select: { id: true, name: true },
    });

    if (!warehouse) {
      return NextResponse.json(
        { error: "Depósito selecionado não encontrado ou inativo." },
        { status: 404 }
      );
    }

    const { token, tokenHash } = generateStockCountToken();
    const expiresAt = new Date(
      Date.now() + data.expiresInHours * 60 * 60 * 1000
    );
    const title =
      data.title && data.title.trim().length > 0
        ? data.title.trim()
        : `Balanço ${warehouse.name} — ${formatDatePtBr(new Date())}`;

    const created = await prisma.stockCountSession.create({
      data: {
        warehouseId: warehouse.id,
        title,
        status: "open",
        tokenHash,
        tokenEncrypted: encryptSecret(token),
        expiresAt,
        notes: data.notes ?? null,
        createdByUserId: auth.user.id,
        createdByUserName: auth.user.name,
      },
      include: STOCK_COUNT_SESSION_INCLUDE,
    });

    const origin = resolveRequestOrigin(request);
    const mobileUrl = `${origin}/contagem/${token}`;
    const qrCodeDataUrl = await QRCode.toDataURL(mobileUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "CREATE",
      entity: "inventory",
      entityId: created.id,
      summary: `Gerou QR Code de contagem mobile "${title}" (${warehouse.name}).`,
      details: {
        sessionId: created.id,
        warehouseId: warehouse.id,
        expiresInHours: data.expiresInHours,
      },
      request,
    });

    return NextResponse.json(
      {
        session: serializeStockCountSession(created),
        mobileUrl,
        qrCodeDataUrl,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível criar a sessão de contagem mobile."
    );
  }
}
