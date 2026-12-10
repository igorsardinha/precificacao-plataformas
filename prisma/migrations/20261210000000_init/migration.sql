-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "usesDefaultPassword" BOOLEAN NOT NULL DEFAULT false,
    "roleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" SERIAL NOT NULL,
    "sku" TEXT NOT NULL,
    "ean" TEXT,
    "name" TEXT NOT NULL,
    "weight" DECIMAL(10,3) NOT NULL,
    "width" DECIMAL(10,2),
    "length" DECIMAL(10,2),
    "height" DECIMAL(10,2),
    "costPrice" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "isKit" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KitItem" (
    "id" SERIAL NOT NULL,
    "kitProductId" INTEGER NOT NULL,
    "componentProductId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KitItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpecialNegotiation" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "purchasePrice" DECIMAL(10,2) NOT NULL,
    "supplier" TEXT,
    "notes" TEXT,
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpecialNegotiation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Platform" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#4f46e5',
    "logoDataUrl" TEXT,
    "commissionRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "fixedFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Platform_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShippingTable" (
    "id" SERIAL NOT NULL,
    "platformId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "reputationLevel" TEXT,
    "shippingType" TEXT NOT NULL DEFAULT 'padrao',
    "capHalfPriceBelow" DECIMAL(10,2),
    "minCost" DECIMAL(10,2),
    "freeShippingMandatoryFrom" DECIMAL(10,2),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShippingTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShippingCostRule" (
    "id" SERIAL NOT NULL,
    "tableId" INTEGER NOT NULL,
    "weightMinKg" DECIMAL(10,3) NOT NULL,
    "weightMaxKg" DECIMAL(10,3),
    "priceMin" DECIMAL(10,2) NOT NULL,
    "priceMax" DECIMAL(10,2),
    "cost" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShippingCostRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductPlatformPrice" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "platformId" INTEGER NOT NULL,
    "shippingTableId" INTEGER,
    "salePrice" DECIMAL(10,2) NOT NULL,
    "customFreight" DECIMAL(10,2),
    "offerOptionalFreeShipping" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductPlatformPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingTableType" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingTableType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingType" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingTable" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "platformId" INTEGER NOT NULL,
    "shippingTableId" INTEGER,
    "tableTypeId" INTEGER,
    "pricingTypeId" INTEGER,
    "commissionRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "fixedFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "taxRateOnCost" DECIMAL(5,2) NOT NULL DEFAULT 10,
    "defaultFreight" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "targetMargin" DECIMAL(6,2) NOT NULL DEFAULT 20,
    "enableOtherAdditions" BOOLEAN NOT NULL DEFAULT false,
    "otherAdditionsType" TEXT NOT NULL DEFAULT 'fixed',
    "defaultOtherAdditions" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "enableOtherDiscounts" BOOLEAN NOT NULL DEFAULT false,
    "otherDiscountsType" TEXT NOT NULL DEFAULT 'fixed',
    "defaultOtherDiscounts" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingTableItem" (
    "id" SERIAL NOT NULL,
    "pricingTableId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "salePrice" DECIMAL(10,2) NOT NULL,
    "customFreight" DECIMAL(10,2),
    "offerOptionalFreeShipping" BOOLEAN NOT NULL DEFAULT false,
    "otherAdditions" DECIMAL(10,2),
    "otherDiscounts" DECIMAL(10,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingTableItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanySettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "companyName" TEXT NOT NULL DEFAULT 'PrecificaHub',
    "companySubtitle" TEXT NOT NULL DEFAULT 'Plataformas & Catálogo',
    "headerTitle" TEXT NOT NULL DEFAULT 'Sistema de Precificação de Plataformas',
    "logoDataUrl" TEXT,
    "primaryColor" TEXT NOT NULL DEFAULT '#4f46e5',
    "sidebarBgColor" TEXT NOT NULL DEFAULT '#0f172a',
    "sidebarTextColor" TEXT NOT NULL DEFAULT '#f1f5f9',
    "accentColor" TEXT NOT NULL DEFAULT '#10b981',
    "loginBgFrom" TEXT NOT NULL DEFAULT '#0f172a',
    "loginBgTo" TEXT NOT NULL DEFAULT '#1e1b4b',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanySettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "userId" TEXT,
    "userName" TEXT NOT NULL,
    "userEmail" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT NOT NULL,
    "details" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Permission_code_key" ON "Permission"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Role_slug_key" ON "Role"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_roleId_idx" ON "User"("roleId");

-- CreateIndex
CREATE INDEX "User_active_idx" ON "User"("active");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");

-- CreateIndex
CREATE INDEX "Product_ean_idx" ON "Product"("ean");

-- CreateIndex
CREATE INDEX "Product_isKit_idx" ON "Product"("isKit");

-- CreateIndex
CREATE INDEX "Product_name_idx" ON "Product"("name");

-- CreateIndex
CREATE INDEX "KitItem_componentProductId_idx" ON "KitItem"("componentProductId");

-- CreateIndex
CREATE UNIQUE INDEX "KitItem_kitProductId_componentProductId_key" ON "KitItem"("kitProductId", "componentProductId");

-- CreateIndex
CREATE INDEX "SpecialNegotiation_productId_active_idx" ON "SpecialNegotiation"("productId", "active");

-- CreateIndex
CREATE INDEX "SpecialNegotiation_active_updatedAt_idx" ON "SpecialNegotiation"("active", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Platform_name_key" ON "Platform"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Platform_slug_key" ON "Platform"("slug");

-- CreateIndex
CREATE INDEX "Platform_active_name_idx" ON "Platform"("active", "name");

-- CreateIndex
CREATE INDEX "ShippingTable_platformId_idx" ON "ShippingTable"("platformId");

-- CreateIndex
CREATE INDEX "ShippingTable_platformId_active_idx" ON "ShippingTable"("platformId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "ShippingTable_platformId_slug_key" ON "ShippingTable"("platformId", "slug");

-- CreateIndex
CREATE INDEX "ShippingCostRule_tableId_weightMinKg_priceMin_idx" ON "ShippingCostRule"("tableId", "weightMinKg", "priceMin");

-- CreateIndex
CREATE INDEX "ProductPlatformPrice_platformId_idx" ON "ProductPlatformPrice"("platformId");

-- CreateIndex
CREATE INDEX "ProductPlatformPrice_shippingTableId_idx" ON "ProductPlatformPrice"("shippingTableId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductPlatformPrice_productId_platformId_key" ON "ProductPlatformPrice"("productId", "platformId");

-- CreateIndex
CREATE UNIQUE INDEX "PricingTableType_name_key" ON "PricingTableType"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PricingType_name_key" ON "PricingType"("name");

-- CreateIndex
CREATE INDEX "PricingTable_platformId_idx" ON "PricingTable"("platformId");

-- CreateIndex
CREATE INDEX "PricingTable_shippingTableId_idx" ON "PricingTable"("shippingTableId");

-- CreateIndex
CREATE INDEX "PricingTable_tableTypeId_idx" ON "PricingTable"("tableTypeId");

-- CreateIndex
CREATE INDEX "PricingTable_pricingTypeId_idx" ON "PricingTable"("pricingTypeId");

-- CreateIndex
CREATE INDEX "PricingTable_updatedAt_idx" ON "PricingTable"("updatedAt");

-- CreateIndex
CREATE INDEX "PricingTableItem_pricingTableId_idx" ON "PricingTableItem"("pricingTableId");

-- CreateIndex
CREATE UNIQUE INDEX "PricingTableItem_pricingTableId_productId_key" ON "PricingTableItem"("pricingTableId", "productId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_createdAt_idx" ON "AuditLog"("entity", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoginAttempt_key_key" ON "LoginAttempt"("key");

-- CreateIndex
CREATE INDEX "LoginAttempt_blockedUntil_idx" ON "LoginAttempt"("blockedUntil");

-- CreateIndex
CREATE INDEX "LoginAttempt_updatedAt_idx" ON "LoginAttempt"("updatedAt");

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitItem" ADD CONSTRAINT "KitItem_kitProductId_fkey" FOREIGN KEY ("kitProductId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KitItem" ADD CONSTRAINT "KitItem_componentProductId_fkey" FOREIGN KEY ("componentProductId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpecialNegotiation" ADD CONSTRAINT "SpecialNegotiation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShippingTable" ADD CONSTRAINT "ShippingTable_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShippingCostRule" ADD CONSTRAINT "ShippingCostRule_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "ShippingTable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPlatformPrice" ADD CONSTRAINT "ProductPlatformPrice_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPlatformPrice" ADD CONSTRAINT "ProductPlatformPrice_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductPlatformPrice" ADD CONSTRAINT "ProductPlatformPrice_shippingTableId_fkey" FOREIGN KEY ("shippingTableId") REFERENCES "ShippingTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingTable" ADD CONSTRAINT "PricingTable_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "Platform"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingTable" ADD CONSTRAINT "PricingTable_shippingTableId_fkey" FOREIGN KEY ("shippingTableId") REFERENCES "ShippingTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingTable" ADD CONSTRAINT "PricingTable_tableTypeId_fkey" FOREIGN KEY ("tableTypeId") REFERENCES "PricingTableType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingTable" ADD CONSTRAINT "PricingTable_pricingTypeId_fkey" FOREIGN KEY ("pricingTypeId") REFERENCES "PricingType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingTable" ADD CONSTRAINT "PricingTable_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingTableItem" ADD CONSTRAINT "PricingTableItem_pricingTableId_fkey" FOREIGN KEY ("pricingTableId") REFERENCES "PricingTable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricingTableItem" ADD CONSTRAINT "PricingTableItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

