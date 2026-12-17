import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-errors";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getSystemParameters,
  normalizeAiModel,
  normalizePricingMode,
  normalizeRoundingMode,
  normalizeTaxBaseMode,
  type SystemParametersDTO,
} from "@/lib/system-parameters";
import { systemParametersSchema } from "@/lib/validators";

export async function GET() {
  try {
    const auth = await requireApiPermission();
    if (auth.response) return auth.response;

    const parameters = await getSystemParameters();
    return NextResponse.json({ parameters });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível carregar os parâmetros do sistema."
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiPermission("parameters:edit");
    if (auth.response) return auth.response;

    const body = await request.json();
    const data = systemParametersSchema.parse(body);

    const resolvedAiModel = normalizeAiModel(data.aiModel);

    const saved = await prisma.systemParameters.upsert({
      where: { id: 1 },
      update: {
        useVolumetricWeight: data.useVolumetricWeight,
        volumetricDivisor: data.volumetricDivisor,
        defaultPricingMode: data.defaultPricingMode,
        defaultTaxRateOnCost: data.defaultTaxRateOnCost,
        defaultTargetMargin: data.defaultTargetMargin,
        defaultTargetMarkup: data.defaultTargetMarkup,
        defaultTargetMarkupFactor: data.defaultTargetMarkupFactor,
        priceRoundingMode: data.priceRoundingMode,
        lowMarginThreshold: data.lowMarginThreshold,
        negotiationExpiryWarningDays: data.negotiationExpiryWarningDays,
        defaultPageSize: data.defaultPageSize,
        enableInventoryManagement: data.enableInventoryManagement,
        aiModel: resolvedAiModel,
        mlAutoSyncStock: data.mlAutoSyncStock,
        taxBaseMode: data.taxBaseMode,
        freeShippingMandatoryThreshold: data.freeShippingMandatoryThreshold,
        freeShippingMinCost: data.freeShippingMinCost,
        defaultPackagingCost: data.defaultPackagingCost,
        blockNegativeMargin: data.blockNegativeMargin,
        allowNegativeStock: data.allowNegativeStock,
        defaultMinStock: data.defaultMinStock,
        defaultSafetyBuffer: data.defaultSafetyBuffer,
        autoUpdateCostWithCmp: data.autoUpdateCostWithCmp,
        mlMaxPriceDropPercent: data.mlMaxPriceDropPercent,
        enableAiCopilot: data.enableAiCopilot,
        enableMarketplaceIntegrations: data.enableMarketplaceIntegrations,
        auditRetentionDays: data.auditRetentionDays,
        sessionExpirationDays: data.sessionExpirationDays,
        forceDefaultPasswordChange: data.forceDefaultPasswordChange,
      },
      create: {
        id: 1,
        useVolumetricWeight: data.useVolumetricWeight,
        volumetricDivisor: data.volumetricDivisor,
        defaultPricingMode: data.defaultPricingMode,
        defaultTaxRateOnCost: data.defaultTaxRateOnCost,
        defaultTargetMargin: data.defaultTargetMargin,
        defaultTargetMarkup: data.defaultTargetMarkup,
        defaultTargetMarkupFactor: data.defaultTargetMarkupFactor,
        priceRoundingMode: data.priceRoundingMode,
        lowMarginThreshold: data.lowMarginThreshold,
        negotiationExpiryWarningDays: data.negotiationExpiryWarningDays,
        defaultPageSize: data.defaultPageSize,
        enableInventoryManagement: data.enableInventoryManagement,
        aiModel: resolvedAiModel,
        mlAutoSyncStock: data.mlAutoSyncStock,
        taxBaseMode: data.taxBaseMode,
        freeShippingMandatoryThreshold: data.freeShippingMandatoryThreshold,
        freeShippingMinCost: data.freeShippingMinCost,
        defaultPackagingCost: data.defaultPackagingCost,
        blockNegativeMargin: data.blockNegativeMargin,
        allowNegativeStock: data.allowNegativeStock,
        defaultMinStock: data.defaultMinStock,
        defaultSafetyBuffer: data.defaultSafetyBuffer,
        autoUpdateCostWithCmp: data.autoUpdateCostWithCmp,
        mlMaxPriceDropPercent: data.mlMaxPriceDropPercent,
        enableAiCopilot: data.enableAiCopilot,
        enableMarketplaceIntegrations: data.enableMarketplaceIntegrations,
        auditRetentionDays: data.auditRetentionDays,
        sessionExpirationDays: data.sessionExpirationDays,
        forceDefaultPasswordChange: data.forceDefaultPasswordChange,
      },
    });

    await recordAuditLog({
      userId: auth.user.id,
      userName: auth.user.name,
      userEmail: auth.user.email,
      action: "UPDATE",
      entity: "parameters",
      entityId: "1",
      summary: `Atualizou parâmetros do sistema (frete cubado: ${
        saved.useVolumetricWeight ? "sim" : "não"
      }, gestão de estoque: ${
        saved.enableInventoryManagement ? "sim" : "não"
      }, modo padrão: ${saved.defaultPricingMode}).`,
      details: data,
      request,
    });

    const parameters: SystemParametersDTO = {
      useVolumetricWeight: saved.useVolumetricWeight,
      volumetricDivisor: saved.volumetricDivisor,
      defaultPricingMode: normalizePricingMode(saved.defaultPricingMode),
      defaultTaxRateOnCost: Number(saved.defaultTaxRateOnCost),
      defaultTargetMargin: Number(saved.defaultTargetMargin),
      defaultTargetMarkup: Number(saved.defaultTargetMarkup),
      defaultTargetMarkupFactor: Number(saved.defaultTargetMarkupFactor),
      priceRoundingMode: normalizeRoundingMode(saved.priceRoundingMode),
      lowMarginThreshold: Number(saved.lowMarginThreshold),
      negotiationExpiryWarningDays: saved.negotiationExpiryWarningDays,
      defaultPageSize: saved.defaultPageSize,
      enableInventoryManagement: saved.enableInventoryManagement,
      aiModel: normalizeAiModel(saved.aiModel),
      mlAutoSyncStock: saved.mlAutoSyncStock,
      taxBaseMode: normalizeTaxBaseMode(saved.taxBaseMode),
      freeShippingMandatoryThreshold: Number(
        saved.freeShippingMandatoryThreshold
      ),
      freeShippingMinCost: Number(saved.freeShippingMinCost),
      defaultPackagingCost: Number(saved.defaultPackagingCost),
      blockNegativeMargin: saved.blockNegativeMargin,
      allowNegativeStock: saved.allowNegativeStock,
      defaultMinStock: saved.defaultMinStock,
      defaultSafetyBuffer: saved.defaultSafetyBuffer,
      autoUpdateCostWithCmp: saved.autoUpdateCostWithCmp,
      mlMaxPriceDropPercent: Number(saved.mlMaxPriceDropPercent),
      enableAiCopilot: saved.enableAiCopilot,
      enableMarketplaceIntegrations: saved.enableMarketplaceIntegrations,
      auditRetentionDays: saved.auditRetentionDays,
      sessionExpirationDays: saved.sessionExpirationDays,
      forceDefaultPasswordChange: saved.forceDefaultPasswordChange,
      updatedAt: saved.updatedAt.toISOString(),
    };

    return NextResponse.json({ parameters });
  } catch (error) {
    return handleApiError(
      error,
      "Não foi possível salvar os parâmetros do sistema."
    );
  }
}
