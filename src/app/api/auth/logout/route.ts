import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { destroySession } from "@/lib/auth";

export async function POST() {
  try {
    await destroySession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Não foi possível encerrar a sessão.");
  }
}
