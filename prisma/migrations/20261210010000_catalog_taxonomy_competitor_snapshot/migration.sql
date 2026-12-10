-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "brand" TEXT,
ADD COLUMN     "category" TEXT,
ADD COLUMN     "competitorPrice" DECIMAL(10,2),
ADD COLUMN     "minMarginPercent" DECIMAL(6,2),
ADD COLUMN     "supplier" TEXT;

-- AlterTable
ALTER TABLE "PricingTableItem" ADD COLUMN     "snapshotCostPrice" DECIMAL(10,2);

-- CreateIndex
CREATE INDEX "Product_brand_idx" ON "Product"("brand");

-- CreateIndex
CREATE INDEX "Product_category_idx" ON "Product"("category");

-- CreateIndex
CREATE INDEX "Product_supplier_idx" ON "Product"("supplier");

