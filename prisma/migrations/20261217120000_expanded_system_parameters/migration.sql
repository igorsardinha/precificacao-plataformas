-- AlterTable
ALTER TABLE "SystemParameters"
  ADD COLUMN "taxBaseMode" TEXT NOT NULL DEFAULT 'cost',
  ADD COLUMN "freeShippingMandatoryThreshold" DECIMAL(10,2) NOT NULL DEFAULT 79.00,
  ADD COLUMN "freeShippingMinCost" DECIMAL(10,2) NOT NULL DEFAULT 12.95,
  ADD COLUMN "defaultPackagingCost" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN "blockNegativeMargin" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "allowNegativeStock" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "defaultMinStock" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "defaultSafetyBuffer" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "autoUpdateCostWithCmp" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "mlMaxPriceDropPercent" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN "enableAiCopilot" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "enableMarketplaceIntegrations" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "auditRetentionDays" INTEGER NOT NULL DEFAULT 180,
  ADD COLUMN "sessionExpirationDays" INTEGER NOT NULL DEFAULT 7,
  ADD COLUMN "forceDefaultPasswordChange" BOOLEAN NOT NULL DEFAULT false;
