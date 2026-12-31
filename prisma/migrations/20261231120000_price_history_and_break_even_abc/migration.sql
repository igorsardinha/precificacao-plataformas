-- CreateTable
CREATE TABLE "PriceCostHistory" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "platformId" INTEGER,
    "eventType" TEXT NOT NULL,
    "previousValue" DECIMAL(10,2),
    "newValue" DECIMAL(10,2) NOT NULL,
    "deltaValue" DECIMAL(10,2),
    "deltaPercent" DECIMAL(8,2),
    "source" TEXT NOT NULL DEFAULT 'manual',
    "notes" TEXT,
    "userId" TEXT,
    "userName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceCostHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyFixedCost" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'operacional',
    "amount" DECIMAL(10,2) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyFixedCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductSalesEstimate" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "platformId" INTEGER NOT NULL,
    "monthlyQuantity" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductSalesEstimate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PriceCostHistory_productId_createdAt_idx" ON "PriceCostHistory"("productId", "createdAt");

-- CreateIndex
CREATE INDEX "PriceCostHistory_productId_eventType_createdAt_idx" ON "PriceCostHistory"("productId", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX "PriceCostHistory_platformId_createdAt_idx" ON "PriceCostHistory"("platformId", "createdAt");

-- CreateIndex
CREATE INDEX "PriceCostHistory_createdAt_idx" ON "PriceCostHistory"("createdAt");

-- CreateIndex
CREATE INDEX "MonthlyFixedCost_active_category_idx" ON "MonthlyFixedCost"("active", "category");

-- CreateIndex
CREATE INDEX "ProductSalesEstimate_platformId_idx" ON "ProductSalesEstimate"("platformId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductSalesEstimate_productId_platformId_key" ON "ProductSalesEstimate"("productId", "platformId");

-- AddForeignKey
ALTER TABLE "PriceCostHistory" ADD CONSTRAINT "PriceCostHistory_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceCostHistory" ADD CONSTRAINT "PriceCostHistory_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSalesEstimate" ADD CONSTRAINT "ProductSalesEstimate_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSalesEstimate" ADD CONSTRAINT "ProductSalesEstimate_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE CASCADE ON UPDATE CASCADE;
