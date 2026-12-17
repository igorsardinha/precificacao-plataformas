import { cache } from "react";
import { prisma } from "./prisma";
import {
  DEFAULT_SYSTEM_PARAMETERS,
  normalizeAiModel,
  normalizePricingMode,
  normalizeRoundingMode,
  normalizeTaxBaseMode,
  type SystemParametersDTO,
} from "./system-parameters-shared";

export * from "./system-parameters-shared";

export const getSystemParameters = cache(
  async (): Promise<SystemParametersDTO> => {
    try {
      const row = await prisma.systemParameters.findUnique({
        where: { id: 1 },
      });

      if (!row) {
        return DEFAULT_SYSTEM_PARAMETERS;
      }

      return {
        useVolumetricWeight: row.useVolumetricWeight,
        volumetricDivisor: row.volumetricDivisor,
        defaultPricingMode: normalizePricingMode(row.defaultPricingMode),
        defaultTaxRateOnCost: Number(row.defaultTaxRateOnCost),
        defaultTargetMargin: Number(row.defaultTargetMargin),
        defaultTargetMarkup: Number(row.defaultTargetMarkup),
        defaultTargetMarkupFactor: Number(row.defaultTargetMarkupFactor),
        priceRoundingMode: normalizeRoundingMode(row.priceRoundingMode),
        lowMarginThreshold: Number(row.lowMarginThreshold),
        negotiationExpiryWarningDays: row.negotiationExpiryWarningDays,
        defaultPageSize: row.defaultPageSize,
        enableInventoryManagement: row.enableInventoryManagement,
        aiModel: normalizeAiModel(row.aiModel),
        mlAutoSyncStock: row.mlAutoSyncStock,
        taxBaseMode: normalizeTaxBaseMode(row.taxBaseMode),
        freeShippingMandatoryThreshold: Number(
          row.freeShippingMandatoryThreshold
        ),
        freeShippingMinCost: Number(row.freeShippingMinCost),
        defaultPackagingCost: Number(row.defaultPackagingCost),
        blockNegativeMargin: row.blockNegativeMargin,
        allowNegativeStock: row.allowNegativeStock,
        defaultMinStock: row.defaultMinStock,
        defaultSafetyBuffer: row.defaultSafetyBuffer,
        autoUpdateCostWithCmp: row.autoUpdateCostWithCmp,
        mlMaxPriceDropPercent: Number(row.mlMaxPriceDropPercent),
        enableAiCopilot: row.enableAiCopilot,
        enableMarketplaceIntegrations: row.enableMarketplaceIntegrations,
        auditRetentionDays: row.auditRetentionDays,
        sessionExpirationDays: row.sessionExpirationDays,
        forceDefaultPasswordChange: row.forceDefaultPasswordChange,
        updatedAt: row.updatedAt.toISOString(),
      };
    } catch {
      return DEFAULT_SYSTEM_PARAMETERS;
    }
  }
);
