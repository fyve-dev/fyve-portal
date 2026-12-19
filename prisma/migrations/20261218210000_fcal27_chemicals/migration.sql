-- CreateEnum
CREATE TYPE "ChemicalMeasure" AS ENUM ('ML', 'G');

-- CreateEnum
CREATE TYPE "ChemicalMovementType" AS ENUM ('ENTRADA', 'SALIDA', 'AJUSTE');

-- AlterTable
ALTER TABLE "document" ADD COLUMN     "section" TEXT;

-- CreateTable
CREATE TABLE "chemical" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "measure" "ChemicalMeasure" NOT NULL DEFAULT 'ML',
    "intendedUse" TEXT,
    "location" TEXT,
    "physicalHazard" TEXT,
    "healthHazard" TEXT,
    "hazardCodes" TEXT,
    "incompatibility" TEXT,
    "hasDataSheet" BOOLEAN NOT NULL DEFAULT false,
    "dataSheetCurrent" BOOLEAN NOT NULL DEFAULT false,
    "hasSds" BOOLEAN NOT NULL DEFAULT false,
    "sdsCurrent" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chemical_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_area" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usage_area_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chemical_movement" (
    "id" TEXT NOT NULL,
    "formatCode" TEXT NOT NULL DEFAULT 'FCAL-27',
    "folio" INTEGER NOT NULL,
    "type" "ChemicalMovementType" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "chemicalId" TEXT NOT NULL,
    "chemicalName" TEXT NOT NULL,
    "measure" "ChemicalMeasure" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "systemQuantity" INTEGER,
    "areaId" TEXT,
    "areaName" TEXT,
    "workerId" TEXT,
    "workerName" TEXT,
    "observations" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "chemical_movement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chemical_active_name_idx" ON "chemical"("active", "name");

-- CreateIndex
CREATE INDEX "usage_area_active_name_idx" ON "usage_area"("active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "chemical_movement_folio_key" ON "chemical_movement"("folio");

-- CreateIndex
CREATE INDEX "chemical_movement_chemicalId_occurredAt_idx" ON "chemical_movement"("chemicalId", "occurredAt");

-- CreateIndex
CREATE INDEX "chemical_movement_occurredAt_idx" ON "chemical_movement"("occurredAt");

-- AddForeignKey
ALTER TABLE "chemical" ADD CONSTRAINT "chemical_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_area" ADD CONSTRAINT "usage_area_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chemical_movement" ADD CONSTRAINT "chemical_movement_chemicalId_fkey" FOREIGN KEY ("chemicalId") REFERENCES "chemical"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chemical_movement" ADD CONSTRAINT "chemical_movement_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "usage_area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chemical_movement" ADD CONSTRAINT "chemical_movement_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chemical_movement" ADD CONSTRAINT "chemical_movement_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chemical_movement" ADD CONSTRAINT "chemical_movement_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

