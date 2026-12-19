-- CreateEnum
CREATE TYPE "CleaningDepartment" AS ENUM ('VENTA_GENERAL', 'FOOD_SERVICE', 'ADMINISTRACION');

-- CreateEnum
CREATE TYPE "CleaningFrequency" AS ENUM ('DIARIO', 'SEMANAL', 'QUINCENAL', 'MENSUAL');

-- CreateTable
CREATE TABLE "cleaning_item" (
    "id" TEXT NOT NULL,
    "department" "CleaningDepartment" NOT NULL,
    "areaKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "frequency" "CleaningFrequency" NOT NULL,
    "position" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "trackedSince" DATE NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cleaning_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cleaning_log" (
    "id" TEXT NOT NULL,
    "formatCode" TEXT NOT NULL,
    "folio" INTEGER NOT NULL,
    "department" "CleaningDepartment" NOT NULL,
    "date" DATE NOT NULL,
    "conforming" BOOLEAN NOT NULL,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "cleaning_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cleaning_log_row" (
    "id" TEXT NOT NULL,
    "logId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "areaKey" TEXT NOT NULL,
    "areaName" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "frequency" "CleaningFrequency" NOT NULL,
    "position" INTEGER NOT NULL,
    "done" BOOLEAN NOT NULL,
    "observation" TEXT,
    "correctiveAction" TEXT,

    CONSTRAINT "cleaning_log_row_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cleaning_log_worker" (
    "id" TEXT NOT NULL,
    "logId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "workerName" TEXT NOT NULL,

    CONSTRAINT "cleaning_log_worker_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cleaning_item_department_areaKey_active_idx" ON "cleaning_item"("department", "areaKey", "active");

-- CreateIndex
CREATE INDEX "cleaning_log_department_date_idx" ON "cleaning_log"("department", "date");

-- CreateIndex
CREATE INDEX "cleaning_log_date_idx" ON "cleaning_log"("date");

-- CreateIndex
CREATE UNIQUE INDEX "cleaning_log_formatCode_folio_key" ON "cleaning_log"("formatCode", "folio");

-- CreateIndex
CREATE INDEX "cleaning_log_row_itemId_done_idx" ON "cleaning_log_row"("itemId", "done");

-- CreateIndex
CREATE UNIQUE INDEX "cleaning_log_row_logId_itemId_key" ON "cleaning_log_row"("logId", "itemId");

-- CreateIndex
CREATE INDEX "cleaning_log_worker_workerId_idx" ON "cleaning_log_worker"("workerId");

-- CreateIndex
CREATE UNIQUE INDEX "cleaning_log_worker_logId_workerId_key" ON "cleaning_log_worker"("logId", "workerId");

-- AddForeignKey
ALTER TABLE "cleaning_item" ADD CONSTRAINT "cleaning_item_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cleaning_log" ADD CONSTRAINT "cleaning_log_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cleaning_log" ADD CONSTRAINT "cleaning_log_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cleaning_log_row" ADD CONSTRAINT "cleaning_log_row_logId_fkey" FOREIGN KEY ("logId") REFERENCES "cleaning_log"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cleaning_log_row" ADD CONSTRAINT "cleaning_log_row_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "cleaning_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cleaning_log_worker" ADD CONSTRAINT "cleaning_log_worker_logId_fkey" FOREIGN KEY ("logId") REFERENCES "cleaning_log"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cleaning_log_worker" ADD CONSTRAINT "cleaning_log_worker_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Lista inicial: los formatos FCAL-14, FCAL-15 y FCAL-16 (rev. 2) del cliente.
INSERT INTO "cleaning_item" ("id", "department", "areaKey", "name", "frequency", "position", "trackedSince") VALUES
  ('fcal14-aduana-sanitaria-1', 'VENTA_GENERAL', 'aduana-sanitaria', 'Tarja lavado de manos', 'DIARIO', 1, CURRENT_DATE),
  ('fcal14-aduana-sanitaria-2', 'VENTA_GENERAL', 'aduana-sanitaria', 'Contenedor de basura', 'DIARIO', 2, CURRENT_DATE),
  ('fcal14-aduana-sanitaria-3', 'VENTA_GENERAL', 'aduana-sanitaria', 'Pisos / Paredes / Techo', 'SEMANAL', 3, CURRENT_DATE),
  ('fcal14-operacion-1', 'VENTA_GENERAL', 'operacion', 'Pisos y andén', 'DIARIO', 1, CURRENT_DATE),
  ('fcal14-operacion-2', 'VENTA_GENERAL', 'operacion', 'Escalera', 'DIARIO', 2, CURRENT_DATE),
  ('fcal14-operacion-3', 'VENTA_GENERAL', 'operacion', 'Paredes / Abanicos', 'QUINCENAL', 3, CURRENT_DATE),
  ('fcal14-operacion-4', 'VENTA_GENERAL', 'operacion', 'Techos / Lámparas', 'MENSUAL', 4, CURRENT_DATE),
  ('fcal14-operacion-5', 'VENTA_GENERAL', 'operacion', 'Báscula de piso', 'MENSUAL', 5, CURRENT_DATE),
  ('fcal14-operacion-6', 'VENTA_GENERAL', 'operacion', 'Refrigerador / báscula portátil', 'DIARIO', 6, CURRENT_DATE),
  ('fcal14-operacion-7', 'VENTA_GENERAL', 'operacion', 'Carro de documentos / bancos', 'DIARIO', 7, CURRENT_DATE),
  ('fcal14-caseta-facturacion-1', 'VENTA_GENERAL', 'caseta-facturacion', 'Pisos', 'DIARIO', 1, CURRENT_DATE),
  ('fcal14-caseta-facturacion-2', 'VENTA_GENERAL', 'caseta-facturacion', 'Estación computadora / paredes', 'MENSUAL', 2, CURRENT_DATE),
  ('fcal14-elevador-1', 'VENTA_GENERAL', 'elevador', 'Limpieza de elevador', 'SEMANAL', 1, CURRENT_DATE),
  ('fcal14-camara-1-1', 'VENTA_GENERAL', 'camara-1', 'Pisos / drenaje', 'DIARIO', 1, CURRENT_DATE),
  ('fcal14-camara-1-2', 'VENTA_GENERAL', 'camara-1', 'Paredes / puerta y cortinas', 'QUINCENAL', 2, CURRENT_DATE),
  ('fcal14-camara-1-3', 'VENTA_GENERAL', 'camara-1', 'Techos / Lámparas', 'MENSUAL', 3, CURRENT_DATE),
  ('fcal14-camara-2-1', 'VENTA_GENERAL', 'camara-2', 'Pisos / drenaje', 'DIARIO', 1, CURRENT_DATE),
  ('fcal14-camara-2-2', 'VENTA_GENERAL', 'camara-2', 'Paredes / puerta y cortinas', 'QUINCENAL', 2, CURRENT_DATE),
  ('fcal14-camara-2-3', 'VENTA_GENERAL', 'camara-2', 'Techos / Lámparas', 'MENSUAL', 3, CURRENT_DATE),
  ('fcal14-rampas-1', 'VENTA_GENERAL', 'rampas', 'Limpieza de rampas', 'DIARIO', 1, CURRENT_DATE),
  ('fcal15-estacion-sanitizacion-1', 'FOOD_SERVICE', 'estacion-sanitizacion', 'Lavado de manos / Tarja de lavado', 'DIARIO', 1, CURRENT_DATE),
  ('fcal15-estacion-sanitizacion-2', 'FOOD_SERVICE', 'estacion-sanitizacion', 'Piso / Contenedor de basura', 'DIARIO', 2, CURRENT_DATE),
  ('fcal15-estacion-sanitizacion-3', 'FOOD_SERVICE', 'estacion-sanitizacion', 'Paredes / Techo', 'SEMANAL', 3, CURRENT_DATE),
  ('fcal15-produccion-1', 'FOOD_SERVICE', 'produccion', 'Pisos / Puerta de entrada', 'DIARIO', 1, CURRENT_DATE),
  ('fcal15-produccion-2', 'FOOD_SERVICE', 'produccion', 'Mesas de trabajo / bancos / escaleras', 'DIARIO', 2, CURRENT_DATE),
  ('fcal15-produccion-3', 'FOOD_SERVICE', 'produccion', 'Paredes / Techos / Lámparas', 'MENSUAL', 3, CURRENT_DATE),
  ('fcal15-produccion-4', 'FOOD_SERVICE', 'produccion', 'Refrigeradores (1, 2 y 3)', 'SEMANAL', 4, CURRENT_DATE),
  ('fcal15-produccion-5', 'FOOD_SERVICE', 'produccion', 'Básculas (1, 2, 3, 4 y 5)', 'DIARIO', 5, CURRENT_DATE),
  ('fcal15-produccion-6', 'FOOD_SERVICE', 'produccion', 'Botes de basura (1, 2 y 3)', 'DIARIO', 6, CURRENT_DATE),
  ('fcal15-produccion-7', 'FOOD_SERVICE', 'produccion', 'Racks de acero (6)', 'DIARIO', 7, CURRENT_DATE),
  ('fcal15-produccion-8', 'FOOD_SERVICE', 'produccion', 'Banda de transporte', 'MENSUAL', 8, CURRENT_DATE),
  ('fcal15-estacion-facturacion-1', 'FOOD_SERVICE', 'estacion-facturacion', 'Estación computadora', 'SEMANAL', 1, CURRENT_DATE),
  ('fcal15-nicho-elevador-1', 'FOOD_SERVICE', 'nicho-elevador', 'Limpieza de nicho elevador', 'SEMANAL', 1, CURRENT_DATE),
  ('fcal15-camara-3-1', 'FOOD_SERVICE', 'camara-3', 'Pisos / drenaje', 'DIARIO', 1, CURRENT_DATE),
  ('fcal15-camara-3-2', 'FOOD_SERVICE', 'camara-3', 'Paredes / puerta y cortinas', 'SEMANAL', 2, CURRENT_DATE),
  ('fcal15-camara-3-3', 'FOOD_SERVICE', 'camara-3', 'Techos / Lámparas', 'MENSUAL', 3, CURRENT_DATE),
  ('fcal15-camara-4-1', 'FOOD_SERVICE', 'camara-4', 'Pisos / drenaje', 'DIARIO', 1, CURRENT_DATE),
  ('fcal15-camara-4-2', 'FOOD_SERVICE', 'camara-4', 'Paredes / puerta y cortinas', 'SEMANAL', 2, CURRENT_DATE),
  ('fcal15-camara-4-3', 'FOOD_SERVICE', 'camara-4', 'Techos / Lámparas', 'MENSUAL', 3, CURRENT_DATE),
  ('fcal16-pasillo-1', 'ADMINISTRACION', 'pasillo', 'Piso (Limpieza #1)', 'DIARIO', 1, CURRENT_DATE),
  ('fcal16-pasillo-2', 'ADMINISTRACION', 'pasillo', 'Piso (Limpieza #2)', 'DIARIO', 2, CURRENT_DATE),
  ('fcal16-pasillo-3', 'ADMINISTRACION', 'pasillo', 'Paredes / Techo', 'MENSUAL', 3, CURRENT_DATE),
  ('fcal16-administracion-1', 'ADMINISTRACION', 'administracion', 'Pisos', 'DIARIO', 1, CURRENT_DATE),
  ('fcal16-administracion-2', 'ADMINISTRACION', 'administracion', 'Escalera', 'DIARIO', 2, CURRENT_DATE),
  ('fcal16-administracion-3', 'ADMINISTRACION', 'administracion', 'Paredes / Techos / Lámparas', 'MENSUAL', 3, CURRENT_DATE),
  ('fcal16-administracion-4', 'ADMINISTRACION', 'administracion', 'Mesa de área de juntas', 'SEMANAL', 4, CURRENT_DATE),
  ('fcal16-administracion-5', 'ADMINISTRACION', 'administracion', 'Refrigerador', 'QUINCENAL', 5, CURRENT_DATE),
  ('fcal16-administracion-6', 'ADMINISTRACION', 'administracion', 'Microondas', 'DIARIO', 6, CURRENT_DATE),
  ('fcal16-administracion-7', 'ADMINISTRACION', 'administracion', 'Botes de basura', 'DIARIO', 7, CURRENT_DATE),
  ('fcal16-comedor-1', 'ADMINISTRACION', 'comedor', 'Pisos / Paredes', 'MENSUAL', 1, CURRENT_DATE),
  ('fcal16-comedor-2', 'ADMINISTRACION', 'comedor', 'Bancos', 'QUINCENAL', 2, CURRENT_DATE),
  ('fcal16-estacionamiento-1', 'ADMINISTRACION', 'estacionamiento', 'Limpieza de estacionamiento', 'MENSUAL', 1, CURRENT_DATE),
  ('fcal16-bano-administrativo-1', 'ADMINISTRACION', 'bano-administrativo', 'Barrer / trapear pisos', 'DIARIO', 1, CURRENT_DATE),
  ('fcal16-bano-administrativo-2', 'ADMINISTRACION', 'bano-administrativo', 'Lavado de sanitarios', 'DIARIO', 2, CURRENT_DATE),
  ('fcal16-bano-administrativo-3', 'ADMINISTRACION', 'bano-administrativo', 'Insumos (jabón, papel secante manos, rollo)', 'DIARIO', 3, CURRENT_DATE),
  ('fcal16-bano-operativo-1', 'ADMINISTRACION', 'bano-operativo', 'Barrer / trapear pisos', 'DIARIO', 1, CURRENT_DATE),
  ('fcal16-bano-operativo-2', 'ADMINISTRACION', 'bano-operativo', 'Lavado de sanitarios', 'DIARIO', 2, CURRENT_DATE),
  ('fcal16-bano-operativo-3', 'ADMINISTRACION', 'bano-operativo', 'Insumos (jabón, papel secante manos, rollo)', 'DIARIO', 3, CURRENT_DATE)
ON CONFLICT ("id") DO NOTHING;
