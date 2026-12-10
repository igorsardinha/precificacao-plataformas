import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { getBrandingSettings } from "@/lib/branding";
import { prisma } from "@/lib/prisma";
import { companyBrandingSchema } from "@/lib/validators";

export async function GET() {
  try {
    const auth = await requireApiPermission();
    if (auth.response) return auth.response;

    const branding = await getBrandingSettings();
    return NextResponse.json({ branding });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar as configurações da empresa."
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiPermission("settings:edit");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = companyBrandingSchema.parse(body);

    const saved = await prisma.companySettings.upsert({
      where: { id: 1 },
      update: {
        companyName: data.companyName,
        companySubtitle: data.companySubtitle,
        headerTitle: data.headerTitle,
        logoDataUrl: data.logoDataUrl,
        primaryColor: data.primaryColor,
        sidebarBgColor: data.sidebarBgColor,
        sidebarTextColor: data.sidebarTextColor,
        accentColor: data.accentColor,
        loginBgFrom: data.loginBgFrom,
        loginBgTo: data.loginBgTo,
      },
      create: {
        id: 1,
        companyName: data.companyName,
        companySubtitle: data.companySubtitle,
        headerTitle: data.headerTitle,
        logoDataUrl: data.logoDataUrl,
        primaryColor: data.primaryColor,
        sidebarBgColor: data.sidebarBgColor,
        sidebarTextColor: data.sidebarTextColor,
        accentColor: data.accentColor,
        loginBgFrom: data.loginBgFrom,
        loginBgTo: data.loginBgTo,
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "branding",
      entityId: "1",
      summary: `Atualizou identidade visual (${saved.companyName}).`,
      details: data,
      request,
    });

    return NextResponse.json({
      branding: {
        companyName: saved.companyName,
        companySubtitle: saved.companySubtitle,
        headerTitle: saved.headerTitle,
        logoDataUrl: saved.logoDataUrl,
        primaryColor: saved.primaryColor,
        sidebarBgColor: saved.sidebarBgColor,
        sidebarTextColor: saved.sidebarTextColor,
        accentColor: saved.accentColor,
        loginBgFrom: saved.loginBgFrom,
        loginBgTo: saved.loginBgTo,
        updatedAt: saved.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível salvar a personalização da empresa."
    );
  }
}
