-- CreateTable
CREATE TABLE "StockCountSession" (
    "id" SERIAL NOT NULL,
    "warehouseId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "tokenHash" TEXT NOT NULL,
    "tokenEncrypted" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdByUserId" TEXT,
    "createdByUserName" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "appliedAt" TIMESTAMP(3),
    "appliedByUserId" TEXT,
    "appliedByUserName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockCountSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockCountItem" (
    "id" SERIAL NOT NULL,
    "sessionId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "countedQuantity" INTEGER NOT NULL DEFAULT 0,
    "scannedCode" TEXT,
    "scanCount" INTEGER NOT NULL DEFAULT 1,
    "lastScannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockCountItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StockCountSession_tokenHash_key" ON "StockCountSession"("tokenHash");

-- CreateIndex
CREATE INDEX "StockCountSession_warehouseId_status_idx" ON "StockCountSession"("warehouseId", "status");

-- CreateIndex
CREATE INDEX "StockCountSession_status_updatedAt_idx" ON "StockCountSession"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "StockCountSession_expiresAt_idx" ON "StockCountSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "StockCountItem_sessionId_productId_key" ON "StockCountItem"("sessionId", "productId");

-- CreateIndex
CREATE INDEX "StockCountItem_sessionId_lastScannedAt_idx" ON "StockCountItem"("sessionId", "lastScannedAt");

-- AddForeignKey
ALTER TABLE "StockCountSession" ADD CONSTRAINT "StockCountSession_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "StockCountSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
