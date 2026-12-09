/**
 * Entradas de materia prima (FCAL-04 / FCAL-03): constantes y reglas compartidas
 * entre el asistente (cliente) y la acción del servidor. Sin dependencias de servidor.
 */
import { z } from "zod";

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

/** Lote interno: día juliano (3 dígitos) + código de producto. 8 dic 2026 + 276 → "342-276". */
export function buildLot(iso: string, productCode: string) {
  return `${String(julianDay(iso)).padStart(3, "0")}-${productCode}`;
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

export const formatFolio = (formatCode: string, folio: number) => `${formatCode} · ${String(folio).padStart(6, "0")}`;

/** Decimales permitidos en la cantidad: solo el kilo se fracciona; piezas, cajas, bultos y manojos son enteros. */
export const quantityDecimals = (unit: UnitKey | "") => (unit === "KILOGRAMO" ? 3 : 0);

/** Total en centavos, sin errores de punto flotante: cantidad (≤ 3 decimales) × precio (≤ 2 decimales). */
export function computeTotal(quantity: string, unitPrice: string): number {
  const q = Number(quantity);
  const p = Number(unitPrice);
  if (!Number.isFinite(q) || !Number.isFinite(p)) return 0;
  // q en milésimas × p en centavos = cienmilésimas de peso; redondeo a centavos.
  const milli = Math.round(q * 1000);
  const cents = Math.round(p * 100);
  return Math.round((milli * cents) / 1000) / 100;
}

/** Número decimal en texto ("12", "12.5"). */
const decimalText = (maxDecimals: number, msg: string) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{1,9}(\\.\\d{1,${maxDecimals}})?$`), msg);

export const entrySchema = z
  .object({
    moduleId: z.string().min(1),
    line: z.enum(["VENTA_GENERAL", "FOOD_SERVICE"]),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
    docType: z.enum(["REMISION", "FACTURA"], "Elige remisión o factura"),
    docNumber: z
      .string()
      .trim()
      .min(1, "Escribe el número de remisión o factura")
      .max(40, "Máximo 40 caracteres")
      .transform((s) => s.toUpperCase()),
    productId: z.string().min(1, "Elige un producto"),
    supplierId: z.string().min(1, "Elige un proveedor"),
    unit: z.enum(["PIEZA", "CAJA", "BULTO", "MANOJO", "KILOGRAMO"], "Elige la unidad"),
    quantity: decimalText(3, "Cantidad inválida").refine((s) => Number(s) > 0, "La cantidad debe ser mayor a 0"),
    unitPrice: decimalText(2, "Precio inválido"),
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
    if (quantityDecimals(d.unit) === 0 && d.quantity.includes("."))
      ctx.addIssue({ code: "custom", path: ["quantity"], message: `La cantidad en ${UNITS[d.unit].label.toLowerCase()}s debe ser un número entero` });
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

export const ENTRY_STATUS = {
  all: "Todas",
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

export const EMPTY_FILTERS: EntryFilters = { from: "", to: "", product: "", supplier: "", user: "", line: "all", status: "all" };
export const FILTER_KEYS = Object.keys(EMPTY_FILTERS) as (keyof EntryFilters)[];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const isRealISO = (s: string) => ISO_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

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
    status: Object.hasOwn(ENTRY_STATUS, status) ? (status as EntryStatusKey) : "all",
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
  (f.from || f.to ? 1 : 0) + (f.product ? 1 : 0) + (f.supplier ? 1 : 0) + (f.user ? 1 : 0) + (f.line !== "all" ? 1 : 0) + (f.status !== "all" ? 1 : 0);
