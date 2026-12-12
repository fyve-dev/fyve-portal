/**
 * Entradas de materia prima (FCAL-04 / FCAL-03): constantes y reglas compartidas
 * entre el asistente (cliente) y la acción del servidor. Sin dependencias de servidor.
 */
import { z } from "./zod-es";

export const TIME_ZONE = "America/Monterrey";

export const LINES = {
  VENTA_GENERAL: { label: "Venta general", formatCode: "FCAL-04", place: "Piso 1" },
  FOOD_SERVICE: { label: "Food Service", formatCode: "FCAL-03", place: "Sótano" },
} as const;
export type EntryLineKey = keyof typeof LINES;
export const LINE_KEYS = Object.keys(LINES) as EntryLineKey[];

export const DOC_TYPES = {
  REMISION: "Remisión",
  FACTURA: "Factura",
} as const;
export type DocTypeKey = keyof typeof DOC_TYPES;

export const UNITS = {
  PIEZA: { short: "PZ", label: "Pieza" },
  CAJA: { short: "CJ", label: "Caja" },
  BULTO: { short: "B", label: "Bulto" },
  MANOJO: { short: "MJO", label: "Manojo" },
  KILOGRAMO: { short: "KG", label: "Kilogramo" },
} as const;
export type UnitKey = keyof typeof UNITS;
export const UNIT_KEYS = Object.keys(UNITS) as UnitKey[];

export const CHECKS = {
  transportNoPests: { group: "transport", label: "Sin plaga" },
  transportClean: { group: "transport", label: "Limpio" },
  productNoPests: { group: "product", label: "Sin plaga" },
  productClean: { group: "product", label: "Limpio" },
  productTemperature: { group: "product", label: "Temperatura" },
  productOdorColor: { group: "product", label: "Buen olor y color" },
} as const;
export type CheckKey = keyof typeof CHECKS;
export const CHECK_KEYS = Object.keys(CHECKS) as CheckKey[];

/** Fecha de hoy en Monterrey como "YYYY-MM-DD". */
export function todayISO(now = new Date()) {
  // en-CA formatea como YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);
}

/** "YYYY-MM-DD" → Date a medianoche UTC (así se guarda en columnas @db.Date). */
export function isoToDate(iso: string) {
  return new Date(`${iso}T00:00:00.000Z`);
}

/** Date de una columna @db.Date → "YYYY-MM-DD". */
export function dateToISO(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Día juliano (1..366) de una fecha "YYYY-MM-DD". */
export function julianDay(iso: string) {
  const d = isoToDate(iso);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.floor((d.getTime() - start) / 86_400_000) + 1;
}

/** Lote interno: código de producto + día juliano (3 dígitos). Producto 276 el 8 dic 2026 → "276-342". */
export function buildLot(iso: string, productCode: string) {
  return `${productCode}-${String(julianDay(iso)).padStart(3, "0")}`;
}

/** Explica el lote en palabras: "276-342" → "Producto 276 · día 342". Null si no tiene ese formato. */
export function describeLot(lot: string) {
  const cut = lot.lastIndexOf("-");
  if (cut <= 0 || !/^\d{3}$/.test(lot.slice(cut + 1))) return null;
  return `Producto ${lot.slice(0, cut)} · día ${lot.slice(cut + 1)}`;
}

/** Fecha "YYYY-MM-DD" legible: "8 dic 2026". */
export function formatISODate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("es-MX", { ...opts, timeZone: "UTC" }).format(isoToDate(iso));
}

const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
export const formatMoney = (n: number) => money.format(n);

const qtyFmt = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 3 });
export const formatQty = (n: number) => qtyFmt.format(n);

/** "20.5 kilogramos", "1 caja", "3 manojos". */
export const formatQtyUnit = (quantity: string | number, unit: UnitKey) => {
  const n = Number(quantity);
  const label = UNITS[unit].label.toLowerCase();
  return `${formatQty(n)} ${n === 1 ? label : `${label}s`}`;
};

/**
 * Conformes y No conformes llevan consecutivos separados por formato: las no conformes
 * no entran al almacén. La llave del contador de conformes es el código del formato.
 */
export const folioKey = (formatCode: string, conforming: boolean) => (conforming ? formatCode : `${formatCode}-NC`);

/** Folio completo: "FCAL-03 · 000008" (conforme) o "FCAL-03 · NC-000003" (no conforme). */
export const formatFolio = (formatCode: string, folio: number, conforming: boolean) =>
  `${formatCode} · ${conforming ? "" : "NC-"}${String(folio).padStart(6, "0")}`;

/** Folio corto para listas: "#8" o "NC-3". */
export const shortFolio = (folio: number, conforming: boolean) => (conforming ? `#${folio}` : `NC-${folio}`);

/** Decimales permitidos en la cantidad: solo el kilo se fracciona; piezas, cajas, bultos y manojos son enteros. */
export const quantityDecimals = (unit: UnitKey | "") => (unit === "KILOGRAMO" ? 3 : 0);

/** Convierte entradas del teclado como «12.» o «.5» a decimales canónicos. */
export function normalizeDecimalText(value: string) {
  const text = value.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return text;
  const [whole, fraction = ""] = text.split(".");
  const integer = whole.replace(/^0+(?=\d)/, "") || "0";
  const decimals = fraction.replace(/0+$/, "");
  return decimals ? `${integer}.${decimals}` : integer;
}

export const MAX_ENTRY_TOTAL_CENTS = BigInt("99999999999999"); // Decimal(14,2)
export const MAX_ENTRY_TOTAL = Number(MAX_ENTRY_TOTAL_CENTS) / 100;

/** Redondeo exacto a centavos, incluso si el producto excede Number.MAX_SAFE_INTEGER. */
export function computeTotalCents(quantity: string, unitPrice: string): bigint {
  const q = normalizeDecimalText(quantity);
  const p = normalizeDecimalText(unitPrice);
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(q) || !/^\d{1,9}(?:\.\d{1,2})?$/.test(p)) return BigInt(0);
  const scaled = (value: string, digits: number) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(digits, "0"));
  };
  return (scaled(q, 3) * scaled(p, 2) + BigInt(500)) / BigInt(1000);
}

export function computeTotal(quantity: string, unitPrice: string): number {
  return Number(computeTotalCents(quantity, unitPrice)) / 100;
}

/** El filtro y la captura comparten la validación de días reales. */
export const isRealISO = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

const decimalText = (maxDecimals: number, msg: string) =>
  z.string().transform(normalizeDecimalText).pipe(z.string().regex(new RegExp(`^\\d{1,9}(\\.\\d{1,${maxDecimals}})?$`), msg));

const entryNumbersShape = {
  unit: z.enum(["PIEZA", "CAJA", "BULTO", "MANOJO", "KILOGRAMO"], "Elige la unidad"),
  quantity: decimalText(3, "Cantidad inválida").refine((s) => Number(s) > 0, "La cantidad debe ser mayor a 0"),
  unitPrice: decimalText(2, "Precio inválido"),
};

function validateEntryNumbers(d: { unit: UnitKey; quantity: string; unitPrice: string }, ctx: z.RefinementCtx) {
  if (quantityDecimals(d.unit) === 0 && d.quantity.includes("."))
    ctx.addIssue({ code: "custom", path: ["quantity"], message: `La cantidad en ${UNITS[d.unit].label.toLowerCase()}s debe ser un número entero` });
  if (computeTotalCents(d.quantity, d.unitPrice) > MAX_ENTRY_TOTAL_CENTS) {
    const message = `El total no puede superar ${formatMoney(MAX_ENTRY_TOTAL)}`;
    ctx.addIssue({ code: "custom", path: ["quantity"], message });
    ctx.addIssue({ code: "custom", path: ["unitPrice"], message });
  }
}

export const entryNumbersSchema = z.object(entryNumbersShape).superRefine(validateEntryNumbers);

export const entrySchema = z
  .object({
    moduleId: z.string().min(1),
    line: z.enum(["VENTA_GENERAL", "FOOD_SERVICE"]),
    date: z.string().refine(isRealISO, "Fecha inválida"),
    docType: z.enum(["REMISION", "FACTURA"], "Elige remisión o factura"),
    docNumber: z
      .string()
      .trim()
      .min(1, "Escribe el número de remisión o factura")
      .max(40, "Máximo 40 caracteres")
      .transform((s) => s.toUpperCase()),
    productId: z.string().min(1, "Elige un producto"),
    supplierId: z.string().min(1, "Elige un proveedor"),
    ...entryNumbersShape,
    transportNoPests: z.boolean(),
    transportClean: z.boolean(),
    productNoPests: z.boolean(),
    productClean: z.boolean(),
    productTemperature: z.boolean(),
    productOdorColor: z.boolean(),
    observations: z
      .string()
      .trim()
      .max(1000)
      .transform((s) => s || null),
  })
  .superRefine((d, ctx) => {
    validateEntryNumbers(d, ctx);
    if (d.date > todayISO()) ctx.addIssue({ code: "custom", path: ["date"], message: "La fecha no puede ser futura" });
    const allOk = CHECK_KEYS.every((k) => d[k]);
    if (!allOk && !d.observations)
      ctx.addIssue({ code: "custom", path: ["observations"], message: "Describe qué no cumplió" });
  });

export type EntryInput = z.input<typeof entrySchema>;

/** Orden "natural" de códigos: numéricos como número, luego alfanuméricos. */
export function compareCodes(a: string, b: string) {
  return a.localeCompare(b, "es", { numeric: true });
}

/* ───────────────────────── Filtros del listado ───────────────────────── */

/** Conformes, No conformes y Anuladas se ven por separado; Conformes es la vista por defecto. */
export const ENTRY_STATUS = {
  ok: "Conformes",
  nc: "No conformes",
  void: "Anuladas",
} as const;
export type EntryStatusKey = keyof typeof ENTRY_STATUS;

export type EntryFilters = {
  /** Rango inclusivo ISO. Solo from representa ese día. */
  from: string;
  to: string;
  product: string;
  supplier: string;
  user: string;
  line: EntryLineKey | "all";
  status: EntryStatusKey;
};

export const EMPTY_FILTERS: EntryFilters = { from: "", to: "", product: "", supplier: "", user: "", line: "all", status: "ok" };
export const FILTER_KEYS = Object.keys(EMPTY_FILTERS) as (keyof EntryFilters)[];

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Lee los filtros de la URL; lo que no es válido se ignora (no truena con URLs editadas a mano). */
export function parseEntryFilters(sp: Record<string, string | string[] | undefined>): EntryFilters {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const today = todayISO();
  let from = isRealISO(get("from")) && get("from") <= today ? get("from") : "";
  let to = isRealISO(get("to")) && get("to") <= today ? get("to") : "";
  if (from && to && from > to) [from, to] = [to, from];
  const id = (k: string) => (ID_RE.test(get(k)) ? get(k) : "");
  const line = get("line");
  const status = get("status");
  return {
    from,
    to,
    product: id("product"),
    supplier: id("supplier"),
    user: id("user"),
    line: LINE_KEYS.includes(line as EntryLineKey) ? (line as EntryLineKey) : "all",
    status: Object.hasOwn(ENTRY_STATUS, status) ? (status as EntryStatusKey) : "ok",
  };
}

/** Filtros → query string (omite los vacíos y los valores por defecto). */
export function filtersToSearch(f: EntryFilters) {
  const sp = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k] && f[k] !== EMPTY_FILTERS[k]) sp.set(k, f[k]);
  return sp.toString();
}

/** Cuántos filtros están activos. */
export const activeFilterCount = (f: EntryFilters) =>
  (f.from || f.to ? 1 : 0) + (f.product ? 1 : 0) + (f.supplier ? 1 : 0) + (f.user ? 1 : 0) + (f.line !== "all" ? 1 : 0) + (f.status !== "ok" ? 1 : 0);
