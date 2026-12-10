import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function handleApiError(error: unknown, fallbackMessage = "Erro interno no servidor.") {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Dados inválidos.",
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(", ")
        : "registro";
      return NextResponse.json(
        { error: `Já existe um registro cadastrado com este valor (${target}).` },
        { status: 409 }
      );
    }

    if (error.code === "P2025") {
      return NextResponse.json(
        { error: "Registro não encontrado." },
        { status: 404 }
      );
    }

    if (error.code === "P2003") {
      return NextResponse.json(
        { error: "Não foi possível concluir pois o registro está em uso." },
        { status: 409 }
      );
    }
  }

  console.error("[API Error]", error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
