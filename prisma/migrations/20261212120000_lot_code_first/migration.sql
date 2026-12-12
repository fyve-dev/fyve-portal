-- Orden del lote confirmado por el cliente: código de producto + día juliano (3 dígitos).
-- Antes se guardaba al revés ("343-135"); se recalcula desde la fecha y el código guardados
-- ("135-343"). Cada corrección queda en la bitácora.
INSERT INTO "audit_log" ("id", "userId", "action", "entity", "entityId", "summary", "before", "after", "at")
SELECT
  gen_random_uuid()::text,
  NULL,
  'entry.lot_fix',
  'StockEntry',
  e."id",
  'Lote corregido: ' || e."lot" || ' → ' || e."newLot" || ' (código de producto + día juliano)',
  jsonb_build_object('lot', e."lot"),
  jsonb_build_object('lot', e."newLot"),
  CURRENT_TIMESTAMP
FROM (
  SELECT "id", "lot", "productCode" || '-' || lpad(to_char("date", 'DDD'), 3, '0') AS "newLot"
  FROM "stock_entry"
) e
WHERE e."lot" <> e."newLot";

UPDATE "stock_entry"
SET "lot" = "productCode" || '-' || lpad(to_char("date", 'DDD'), 3, '0')
WHERE "lot" <> "productCode" || '-' || lpad(to_char("date", 'DDD'), 3, '0');
