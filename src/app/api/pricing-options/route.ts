import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializePricingOption } from "@/lib/serializers";
import { pricingCategoryCreateSchema } from "@/lib/validators";

export async function GET() {
  try {
    const auth = await requireApiPermission([
      "pricing_options:view",
      "calculator:view",
      "pricing_tables:view",
    ]);
    if (auth.response) return auth.response;

    const [tableTypes, pricingTypes] = await Promise.all([
      prisma.pricingTableType.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
        include: {
          _count: { select: { pricingTables: true } },
        },
      }),
      prisma.pricingType.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
        include: {
          _count: { select: { pricingTables: true } },
        },
      }),
    ]);

    return NextResponse.json({
      tableTypes: tableTypes.map(serializePricingOption),
      pricingTypes: pricingTypes.map(serializePricingOption),
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar os tipos de tabela e de precificação."
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiPermission("pricing_options:manage");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = pricingCategoryCreateSchema.parse(body);

    const existing =
      data.kind === "table_type"
        ? await prisma.pricingTableType.findFirst({
            where: { name: { equals: data.name, mode: "insensitive" } },
            select: { id: true },
          })
        : await prisma.pricingType.findFirst({
            where: { name: { equals: data.name, mode: "insensitive" } },
            select: { id: true },
          });

    if (existing) {
      return NextResponse.json(
        { error: `Já existe um cadastro com o nome "${data.name}".` },
        { status: 409 }
      );
    }

    const created =
      data.kind === "table_type"
        ? await prisma.pricingTableType.create({
            data: { name: data.name, active: data.active },
            include: { _count: { select: { pricingTables: true } } },
          })
        : await prisma.pricingType.create({
            data: { name: data.name, active: data.active },
            include: { _count: { select: { pricingTables: true } } },
          });

    return NextResponse.json(
      { item: serializePricingOption(created) },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, "Não foi possível cadastrar o tipo.");
  }
}
