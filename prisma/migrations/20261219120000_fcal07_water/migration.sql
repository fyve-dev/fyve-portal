-- FCAL-07 Revisión de cloro residual y pH en agua (módulo 06).
-- CreateTable
CREATE TABLE "water_check" (
    "id" TEXT NOT NULL,
    "formatCode" TEXT NOT NULL DEFAULT 'FCAL-07',
    "folio" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "instrument" TEXT NOT NULL,
    "chlorinePpm" DECIMAL(4,2) NOT NULL,
    "chlorineMin" DECIMAL(4,2) NOT NULL,
    "chlorineMax" DECIMAL(4,2) NOT NULL,
    "chlorineOk" BOOLEAN NOT NULL,
    "ph" DECIMAL(4,2) NOT NULL,
    "phMin" DECIMAL(4,2) NOT NULL,
    "phMax" DECIMAL(4,2) NOT NULL,
    "phOk" BOOLEAN NOT NULL,
    "conforming" BOOLEAN NOT NULL,
    "observation" TEXT,
    "correctiveAction" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "water_check_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "water_check_folio_key" ON "water_check"("folio");

-- CreateIndex
CREATE INDEX "water_check_date_idx" ON "water_check"("date");

-- AddForeignKey
ALTER TABLE "water_check" ADD CONSTRAINT "water_check_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "water_check" ADD CONSTRAINT "water_check_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

