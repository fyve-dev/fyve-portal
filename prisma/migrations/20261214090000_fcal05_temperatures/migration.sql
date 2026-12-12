-- FCAL-05 Registro de temperaturas de cámaras frías y equipos (módulo 06).
-- CreateTable
CREATE TABLE "temp_log" (
    "id" TEXT NOT NULL,
    "formatCode" TEXT NOT NULL DEFAULT 'FCAL-05',
    "folio" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "slot" INTEGER NOT NULL,
    "conforming" BOOLEAN NOT NULL,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "temp_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "temp_reading" (
    "id" TEXT NOT NULL,
    "logId" TEXT NOT NULL,
    "unitKey" TEXT NOT NULL,
    "unitName" TEXT NOT NULL,
    "minC" DECIMAL(4,1),
    "maxC" DECIMAL(4,1),
    "tempC" DECIMAL(4,1),
    "outOfService" BOOLEAN NOT NULL DEFAULT false,
    "conforming" BOOLEAN NOT NULL,
    "observation" TEXT,
    "correctiveAction" TEXT,

    CONSTRAINT "temp_reading_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "temp_log_folio_key" ON "temp_log"("folio");

-- CreateIndex
CREATE INDEX "temp_log_date_slot_idx" ON "temp_log"("date", "slot");

-- CreateIndex
CREATE INDEX "temp_reading_unitKey_idx" ON "temp_reading"("unitKey");

-- CreateIndex
CREATE UNIQUE INDEX "temp_reading_logId_unitKey_key" ON "temp_reading"("logId", "unitKey");

-- AddForeignKey
ALTER TABLE "temp_log" ADD CONSTRAINT "temp_log_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temp_log" ADD CONSTRAINT "temp_log_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temp_reading" ADD CONSTRAINT "temp_reading_logId_fkey" FOREIGN KEY ("logId") REFERENCES "temp_log"("id") ON DELETE CASCADE ON UPDATE CASCADE;
