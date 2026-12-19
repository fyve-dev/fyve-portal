-- FMTTO-03 Inspección diaria a equipos (módulo 15).
-- CreateTable
CREATE TABLE "equipment_item" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "frequency" "CleaningFrequency" NOT NULL,
    "position" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "trackedSince" DATE NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equipment_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_log" (
    "id" TEXT NOT NULL,
    "formatCode" TEXT NOT NULL DEFAULT 'FMTTO-03',
    "folio" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "conforming" BOOLEAN NOT NULL,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "equipment_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_log_row" (
    "id" TEXT NOT NULL,
    "logId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "frequency" "CleaningFrequency" NOT NULL,
    "position" INTEGER NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "observation" TEXT,
    "correctiveAction" TEXT,

    CONSTRAINT "equipment_log_row_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "equipment_item_active_position_idx" ON "equipment_item"("active", "position");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_log_folio_key" ON "equipment_log"("folio");

-- CreateIndex
CREATE INDEX "equipment_log_date_idx" ON "equipment_log"("date");

-- CreateIndex
CREATE INDEX "equipment_log_row_itemId_idx" ON "equipment_log_row"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_log_row_logId_itemId_key" ON "equipment_log_row"("logId", "itemId");

-- AddForeignKey
ALTER TABLE "equipment_item" ADD CONSTRAINT "equipment_item_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_log" ADD CONSTRAINT "equipment_log_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_log" ADD CONSTRAINT "equipment_log_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_log_row" ADD CONSTRAINT "equipment_log_row_logId_fkey" FOREIGN KEY ("logId") REFERENCES "equipment_log"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_log_row" ADD CONSTRAINT "equipment_log_row_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "equipment_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Lista inicial: el formato FMTTO-03 del cliente (el renglón 16 del Excel trae frecuencia pero no equipo, así que no se incluye).
INSERT INTO "equipment_item" ("id", "name", "frequency", "position", "trackedSince") VALUES
  ('fmtto03-1', 'Elevador principal', 'SEMANAL', 1, CURRENT_DATE),
  ('fmtto03-2', 'Enfriador 1 (Cámara enfriamiento 1)', 'DIARIO', 2, CURRENT_DATE),
  ('fmtto03-3', 'Enfriador 2 (Cámara enfriamiento 2)', 'DIARIO', 3, CURRENT_DATE),
  ('fmtto03-4', 'Enfriador 3 (Cámara enfriamiento 3)', 'DIARIO', 4, CURRENT_DATE),
  ('fmtto03-5', 'Enfriador 4 (Cámara enfriamiento 4)', 'DIARIO', 5, CURRENT_DATE),
  ('fmtto03-6', 'Congelador de piso horizontal 1', 'DIARIO', 6, CURRENT_DATE),
  ('fmtto03-7', 'Refrigerador vertical 1 (sótano)', 'DIARIO', 7, CURRENT_DATE),
  ('fmtto03-8', 'Refrigerador vertical 2 (piso principal)', 'DIARIO', 8, CURRENT_DATE),
  ('fmtto03-9', 'Tarja triple (estación de sanitización)', 'DIARIO', 9, CURRENT_DATE),
  ('fmtto03-10', 'Báscula de piso', 'DIARIO', 10, CURRENT_DATE),
  ('fmtto03-11', 'Mesas de acero inoxidable (3) - producción', 'DIARIO', 11, CURRENT_DATE),
  ('fmtto03-12', 'Racks de acero (10)', 'SEMANAL', 12, CURRENT_DATE),
  ('fmtto03-13', 'Carrito de transporte grado alimenticio (1) - producción', 'DIARIO', 13, CURRENT_DATE),
  ('fmtto03-14', 'Racks de acero inoxidable (1) - prelavado', 'SEMANAL', 14, CURRENT_DATE),
  ('fmtto03-15', 'Báscula digital', 'DIARIO', 15, CURRENT_DATE),
  ('fmtto03-16', 'Tarja de prelavado', 'DIARIO', 16, CURRENT_DATE),
  ('fmtto03-17', 'Refrigerador vertical 3 (sótano, puerta de vidrio)', 'DIARIO', 17, CURRENT_DATE);
