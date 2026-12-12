-- AlterTable
ALTER TABLE "ShippingTable" ADD COLUMN     "volumetricDivisor" INTEGER,
ADD COLUMN     "volumetricMode" TEXT NOT NULL DEFAULT 'global';

-- AlterTable
ALTER TABLE "PricingTable" ADD COLUMN     "pricingMode" TEXT NOT NULL DEFAULT 'margin';

-- CreateTable
CREATE TABLE "SystemParameters" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "useVolumetricWeight" BOOLEAN NOT NULL DEFAULT true,
    "volumetricDivisor" INTEGER NOT NULL DEFAULT 6000,
    "defaultPricingMode" TEXT NOT NULL DEFAULT 'margin',
    "defaultTaxRateOnCost" DECIMAL(5,2) NOT NULL DEFAULT 10,
    "defaultTargetMargin" DECIMAL(6,2) NOT NULL DEFAULT 20,
    "defaultTargetMarkup" DECIMAL(6,2) NOT NULL DEFAULT 50,
    "defaultTargetMarkupFactor" DECIMAL(6,2) NOT NULL DEFAULT 2.00,
    "priceRoundingMode" TEXT NOT NULL DEFAULT 'none',
    "lowMarginThreshold" DECIMAL(5,2) NOT NULL DEFAULT 15,
    "negotiationExpiryWarningDays" INTEGER NOT NULL DEFAULT 7,
    "defaultPageSize" INTEGER NOT NULL DEFAULT 25,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemParameters_pkey" PRIMARY KEY ("id")
);

