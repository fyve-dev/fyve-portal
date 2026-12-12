-- FCAL-02 Buenas prácticas de manufactura (módulo 03): trabajadores y revisión diaria.
-- CreateTable
CREATE TABLE "worker" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "worker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hygiene_check" (
    "id" TEXT NOT NULL,
    "formatCode" TEXT NOT NULL DEFAULT 'FCAL-02',
    "folio" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "conforming" BOOLEAN NOT NULL,
    "reviewedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "hygiene_check_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hygiene_check_row" (
    "id" TEXT NOT NULL,
    "checkId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "workerName" TEXT NOT NULL,
    "clean" BOOLEAN NOT NULL,
    "healthy" BOOLEAN NOT NULL,
    "uniformPpe" BOOLEAN NOT NULL,
    "noJewelry" BOOLEAN NOT NULL,
    "handWashing" BOOLEAN NOT NULL,
    "hairnetMask" BOOLEAN NOT NULL,
    "shortNails" BOOLEAN NOT NULL,
    "conforming" BOOLEAN NOT NULL,
    "observation" TEXT,
    "correctiveAction" TEXT,

    CONSTRAINT "hygiene_check_row_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "worker_active_name_idx" ON "worker"("active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "hygiene_check_folio_key" ON "hygiene_check"("folio");

-- CreateIndex
CREATE INDEX "hygiene_check_date_idx" ON "hygiene_check"("date");

-- CreateIndex
CREATE INDEX "hygiene_check_row_workerId_conforming_idx" ON "hygiene_check_row"("workerId", "conforming");

-- CreateIndex
CREATE UNIQUE INDEX "hygiene_check_row_checkId_workerId_key" ON "hygiene_check_row"("checkId", "workerId");

-- AddForeignKey
ALTER TABLE "worker" ADD CONSTRAINT "worker_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hygiene_check" ADD CONSTRAINT "hygiene_check_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hygiene_check" ADD CONSTRAINT "hygiene_check_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hygiene_check_row" ADD CONSTRAINT "hygiene_check_row_checkId_fkey" FOREIGN KEY ("checkId") REFERENCES "hygiene_check"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hygiene_check_row" ADD CONSTRAINT "hygiene_check_row_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

