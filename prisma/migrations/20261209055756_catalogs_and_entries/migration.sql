-- CreateEnum
CREATE TYPE "EntryDocType" AS ENUM ('REMISION', 'FACTURA');

-- CreateEnum
CREATE TYPE "EntryLine" AS ENUM ('VENTA_GENERAL', 'FOOD_SERVICE');

-- CreateEnum
CREATE TYPE "Unit" AS ENUM ('PIEZA', 'CAJA', 'BULTO', 'MANOJO', 'KILOGRAMO');

-- CreateTable
CREATE TABLE "product" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "photoUrl" TEXT,
    "photoPathname" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rfc" TEXT,
    "curp" TEXT,
    "contactName" TEXT,
    "phone" TEXT,
    "mobile" TEXT,
    "email" TEXT,
    "street" TEXT,
    "extNumber" TEXT,
    "intNumber" TEXT,
    "neighborhood" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postalCode" TEXT,
    "country" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_entry" (
    "id" TEXT NOT NULL,
    "line" "EntryLine" NOT NULL,
    "formatCode" TEXT NOT NULL,
    "folio" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "docType" "EntryDocType" NOT NULL,
    "docNumber" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productCode" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "supplierCode" TEXT NOT NULL,
    "supplierName" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit" "Unit" NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "lot" TEXT NOT NULL,
    "transportNoPests" BOOLEAN NOT NULL,
    "transportClean" BOOLEAN NOT NULL,
    "productNoPests" BOOLEAN NOT NULL,
    "productClean" BOOLEAN NOT NULL,
    "productTemperature" BOOLEAN NOT NULL,
    "productOdorColor" BOOLEAN NOT NULL,
    "conforming" BOOLEAN NOT NULL,
    "observations" TEXT,
    "receivedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "stock_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folio_counter" (
    "key" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "folio_counter_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_code_key" ON "product"("code");

-- CreateIndex
CREATE INDEX "product_active_name_idx" ON "product"("active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_code_key" ON "supplier"("code");

-- CreateIndex
CREATE INDEX "supplier_active_name_idx" ON "supplier"("active", "name");

-- CreateIndex
CREATE INDEX "stock_entry_date_idx" ON "stock_entry"("date");

-- CreateIndex
CREATE INDEX "stock_entry_receivedById_productId_idx" ON "stock_entry"("receivedById", "productId");

-- CreateIndex
CREATE INDEX "stock_entry_productId_supplierId_idx" ON "stock_entry"("productId", "supplierId");

-- CreateIndex
CREATE INDEX "stock_entry_docNumber_idx" ON "stock_entry"("docNumber");

-- CreateIndex
CREATE UNIQUE INDEX "stock_entry_formatCode_folio_key" ON "stock_entry"("formatCode", "folio");

-- AddForeignKey
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
