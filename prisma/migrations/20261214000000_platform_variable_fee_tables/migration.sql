-- AlterTable
ALTER TABLE "ProductPlatformPrice" ADD COLUMN     "feeTableId" INTEGER;

-- AlterTable
ALTER TABLE "PricingTable" ADD COLUMN     "feeTableId" INTEGER;

-- CreateTable
CREATE TABLE "FeeTable" (
    "id" SERIAL NOT NULL,
    "platformId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "sellerType" TEXT NOT NULL DEFAULT 'geral',
    "extraPercentRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "extraPercentMaxCap" DECIMAL(10,2),
    "fixedFeeHalfPriceBelow" DECIMAL(10,2),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeeTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeRule" (
    "id" SERIAL NOT NULL,
    "tableId" INTEGER NOT NULL,
    "priceMin" DECIMAL(10,2) NOT NULL,
    "priceMax" DECIMAL(10,2),
    "commissionRate" DECIMAL(5,2) NOT NULL,
    "fixedFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeeRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FeeTable_platformId_active_idx" ON "FeeTable"("platformId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "FeeTable_platformId_slug_key" ON "FeeTable"("platformId", "slug");

-- CreateIndex
CREATE INDEX "FeeRule_tableId_priceMin_idx" ON "FeeRule"("tableId", "priceMin");

-- CreateIndex
CREATE INDEX "ProductPlatformPrice_feeTableId_idx" ON "ProductPlatformPrice"("feeTableId");

-- CreateIndex
CREATE INDEX "PricingTable_feeTableId_idx" ON "PricingTable"("feeTableId");

-- AddForeignKey
ALTER TABLE "FeeTable" ADD CONSTRAINT "FeeTable_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeRule" ADD CONSTRAINT "FeeRule_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "FeeTable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPlatformPrice" ADD CONSTRAINT "ProductPlatformPrice_feeTableId_fkey" FOREIGN KEY ("feeTableId") REFERENCES "FeeTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingTable" ADD CONSTRAINT "PricingTable_feeTableId_fkey" FOREIGN KEY ("feeTableId") REFERENCES "FeeTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;
