-- Conformes y No conformes llevan consecutivos separados por formato
-- (las no conformes no entran al almacén). Contadores: "FCAL-03" (conformes) y "FCAL-03-NC".

-- DropIndex
DROP INDEX "stock_entry_formatCode_folio_key";

-- CreateIndex
CREATE UNIQUE INDEX "stock_entry_formatCode_conforming_folio_key" ON "stock_entry"("formatCode", "conforming", "folio");

-- Renumeración de los registros existentes: desde 1, por formato y conformidad, en orden de captura.
-- Las anuladas conservan su lugar en su secuencia. Cada cambio queda en la bitácora (auditoría).
INSERT INTO "audit_log" ("id", "userId", "action", "entity", "entityId", "summary", "before", "after", "at")
SELECT
  gen_random_uuid()::text,
  NULL,
  'entry.renumber',
  'StockEntry',
  r."id",
  'Folio renumerado: ' || r."formatCode" || ' #' || r."folio" || ' → ' || r."formatCode" || ' '
    || CASE WHEN r."conforming" THEN '#' ELSE 'NC-' END || r."newFolio"
    || ' (consecutivos separados de conformes y no conformes)',
  jsonb_build_object('formatCode', r."formatCode", 'folio', r."folio", 'conforming', r."conforming"),
  jsonb_build_object('formatCode', r."formatCode", 'folio', r."newFolio", 'conforming', r."conforming"),
  CURRENT_TIMESTAMP
FROM (
  SELECT "id", "formatCode", "conforming", "folio",
    ROW_NUMBER() OVER (PARTITION BY "formatCode", "conforming" ORDER BY "createdAt", "id")::int AS "newFolio"
  FROM "stock_entry"
) r
WHERE r."folio" <> r."newFolio" OR NOT r."conforming";

-- En dos pasos (negativo → positivo) para no chocar con el índice único a medio camino.
UPDATE "stock_entry" s
SET "folio" = -r."newFolio"
FROM (
  SELECT "id",
    ROW_NUMBER() OVER (PARTITION BY "formatCode", "conforming" ORDER BY "createdAt", "id")::int AS "newFolio"
  FROM "stock_entry"
) r
WHERE s."id" = r."id";

UPDATE "stock_entry" SET "folio" = -"folio" WHERE "folio" < 0;

-- Contadores = último folio usado en cada secuencia; los que no tienen registros vuelven a 0.
INSERT INTO "folio_counter" ("key", "value")
SELECT "formatCode" || CASE WHEN "conforming" THEN '' ELSE '-NC' END, MAX("folio")
FROM "stock_entry"
GROUP BY 1
ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value";

UPDATE "folio_counter" SET "value" = 0
WHERE "key" NOT IN (
  SELECT DISTINCT "formatCode" || CASE WHEN "conforming" THEN '' ELSE '-NC' END FROM "stock_entry"
);
