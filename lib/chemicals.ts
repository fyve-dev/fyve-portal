/**
 * FCAL-27 Bitácora de despacho de sustancias químicas: constantes y reglas compartidas
 * entre el asistente (cliente) y las acciones del servidor. Sin dependencias de servidor.
 */
import { z } from "./zod-es";
import { cleanText } from "./catalog";
import { normalize } from "./utils";
import { isoToDate, isRealISO, normalizeDecimalText, TIME_ZONE, todayISO } from "./entries";

export const CHEM_FORMAT = "FCAL-27";
export const CHEM_SLUG = "quimicos";

/** Hasta cuántos días atrás se puede capturar un movimiento. */
export const BACKDATE_DAYS = 31;

/** Unidad base (la que se guarda) y la grande, que equivale a 1000 de la base. */
export const MEASURES = {
  ML: { label: "Líquido", base: "ml", big: "L" },
  G: { label: "Polvo o sólido", base: "g", big: "kg" },
} as const;
export type MeasureKey = keyof typeof MEASURES;
export type UnitScale = "base" | "big";

export const MOVEMENT_TYPES = {
  ENTRADA: { label: "Entrada", plural: "Entradas" },
  SALIDA: { label: "Salida", plural: "Salidas" },
  AJUSTE: { label: "Ajuste", plural: "Ajustes" },
} as const;
export type MovementTypeKey = keyof typeof MOVEMENT_TYPES;

/** Tope por movimiento: 10,000 L / kg. Evita errores de dedo y cabe de sobra en un entero. */
export const MAX_QUANTITY = 10_000_000;

/** Folio completo: "FCAL-27 · 000012". */
export const formatChemFolio = (folio: number) => `${CHEM_FORMAT} · ${String(folio).padStart(6, "0")}`;

const qty = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 3 });

/** 200 → "200 ml"; 1500 → "1.5 L". */
export function formatAmount(amount: number, measure: MeasureKey) {
  const m = MEASURES[measure];
  return Math.abs(amount) >= 1000 ? `${qty.format(amount / 1000)} ${m.big}` : `${qty.format(amount)} ${m.base}`;
}

/** Texto del teclado → unidades base (entero). Null si no es válido. "1.5" en L = 1500. */
export function parseAmount(text: string, scale: UnitScale): number | null {
  const t = normalizeDecimalText(text);
  if (!(scale === "big" ? /^\d{1,9}(\.\d{1,3})?$/ : /^\d{1,9}$/).test(t)) return null;
  // Por partes y con enteros: 1.005 × 1000 en punto flotante no es exacto.
  const [whole, fraction = ""] = t.split(".");
  return scale === "big" ? Number(whole) * 1000 + Number(fraction.padEnd(3, "0")) : Number(whole);
}

/* ───────────────────────── Fecha y hora de Monterrey ───────────────────────── */

/** "HH:mm" (24 h). */
export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

// Nuevo León no tiene horario de verano desde 2022: siempre UTC−6.
const OFFSET = "-06:00";
export const localToDate = (iso: string, time: string) => new Date(`${iso}T${time}:00${OFFSET}`);

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const timeOf = (d: Date) => timeFmt.format(d);
const timeLabelFmt = new Intl.DateTimeFormat("es-MX", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
/** Para mostrar, igual que el resto del portal: "09:37 p.m.". */
export const timeLabel = (d: Date) => timeLabelFmt.format(d);
export const dayOf = (d: Date) => todayISO(d);

const shiftDay = (iso: string, n: number) => new Date(isoToDate(iso).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const minMovementDate = (today = todayISO()) => shiftDay(today, -BACKDATE_DAYS);

/** Rango [inicio, fin) de los días locales from..to. Un extremo vacío queda abierto. */
export const dayRange = (from: string, to: string) => ({
  ...(from ? { gte: localToDate(from, "00:00") } : {}),
  ...(to ? { lt: localToDate(shiftDay(to, 1), "00:00") } : {}),
});

/** La hora de los movimientos se guarda al minuto; dentro del mismo minuto decide el orden de captura. */
export const startOfMinute = (d: Date) => new Date(Math.floor(d.getTime() / 60_000) * 60_000);

/**
 * Cuándo ocurrió un movimiento. "Ahora" usa el reloj del servidor, no el del iPad: un reloj adelantado o
 * atrasado cambiaría el orden respecto a los conteos. Una hora elegida a mano nunca queda en el futuro.
 */
export function resolveOccurredAt(d: { when: "now" | "other"; date: string; time: string }, now: Date) {
  const current = startOfMinute(now);
  if (d.when === "now") return current;
  const chosen = localToDate(d.date, d.time);
  return chosen > current ? current : chosen;
}

/* ───────────────────────── Saldo ───────────────────────── */

export type BalanceMovement = { id: string; type: MovementTypeKey; quantity: number; occurredAt: Date; createdAt: Date };

/**
 * Única fuente del saldo: recorre los movimientos vigentes en orden.
 * La entrada suma, la salida resta y el ajuste FIJA el saldo en lo contado, así que
 * algo capturado tarde con fecha anterior a un conteo no cambia lo que hay hoy.
 */
export function runningBalances(movements: BalanceMovement[]) {
  const ordered = [...movements].sort(
    (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime() || a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1),
  );
  const after = new Map<string, number>();
  let balance = 0;
  let firstNegative: { id: string; balance: number } | null = null;
  for (const m of ordered) {
    balance = m.type === "AJUSTE" ? m.quantity : m.type === "ENTRADA" ? balance + m.quantity : balance - m.quantity;
    after.set(m.id, balance);
    if (balance < 0 && !firstNegative) firstNegative = { id: m.id, balance };
  }
  return { balance, after, firstNegative };
}

/** Cuánto se puede sacar en ese momento sin dejar en negativo ni ese saldo ni los posteriores. */
export function availableAt(movements: BalanceMovement[], candidate: BalanceMovement) {
  const { after } = runningBalances([...movements, { ...candidate, quantity: 0, type: "SALIDA" }]);
  const order = [...after.entries()];
  const start = order.findIndex(([id]) => id === candidate.id);
  const byId = new Map(movements.map((m) => [m.id, m]));
  let available = order[start][1];
  for (const [id, balance] of order.slice(start + 1)) {
    if (byId.get(id)!.type === "AJUSTE") break; // el conteo vuelve a fijar el saldo
    available = Math.min(available, balance);
  }
  return Math.max(available, 0);
}

/**
 * Lo más que se podría sacar eligiendo algún momento desde `since` hasta ahora. Solo supera al saldo actual
 * si hubo un conteo: antes de él pudo haber más. Con esto el asistente sabe si vale la pena pedir la fecha.
 */
export function peakAvailable(movements: BalanceMovement[], since: Date) {
  const { after } = runningBalances(movements);
  const byId = new Map(movements.map((m) => [m.id, m]));
  const ordered = [...after.entries()].map(([id, balance]) => ({ m: byId.get(id)!, balance }));
  let peak = 0;
  let available = Infinity;
  // De atrás hacia adelante: en cada tramo entre dos movimientos, el menor saldo hasta el siguiente conteo.
  for (let i = ordered.length - 1; i >= 0; i--) {
    const next = ordered[i + 1];
    if (next && next.m.occurredAt < since) break;
    available = Math.min(next?.m.type === "AJUSTE" ? Infinity : available, ordered[i].balance);
    peak = Math.max(peak, available);
  }
  return peak;
}

/* ───────────────────────── Validación ───────────────────────── */

const text = (min: number, minMsg: string, max: number) =>
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().min(min, minMsg).max(max, `Máximo ${max} caracteres`));
const optText = (max: number) =>
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(max, `Máximo ${max} caracteres`))
    .transform((s) => s || null);
const id = (msg: string) => z.string().min(1, msg).max(64);
const amount = z.number().int("Cantidad inválida").max(MAX_QUANTITY, "La cantidad es demasiado grande. Revisa la unidad.");

export const areaNameSchema = text(2, "Escribe el nombre del área", 80);

export const chemicalSchema = z.object({
  name: text(2, "Escribe el nombre del químico", 120),
  brand: optText(80),
  measure: z.enum(["ML", "G"], "Elige cómo se mide"),
  intendedUse: optText(200),
  location: optText(120),
  physicalHazard: optText(300),
  healthHazard: optText(60),
  hazardCodes: optText(120),
  incompatibility: optText(300),
  hasDataSheet: z.boolean(),
  dataSheetCurrent: z.boolean(),
  hasSds: z.boolean(),
  sdsCurrent: z.boolean(),
});
export type ChemicalFields = z.output<typeof chemicalSchema>;
export type ChemicalInput = z.input<typeof chemicalSchema>;

/** Mismo nombre y marca (sin acentos ni mayúsculas) = mismo químico. */
export const chemicalKey = (c: { name: string; brand: string | null }) => normalize(`${c.name}|${c.brand ?? ""}`);

/** Tolerancia para relojes de iPad un poco adelantados. */
const CLOCK_SKEW_MS = 5 * 60_000;

export const movementSchema = z
  .object({
    moduleId: z.string().min(1),
    type: z.enum(["ENTRADA", "SALIDA"], "Elige entrada o salida"),
    chemicalId: id("Elige el químico"),
    quantity: amount.min(1, "La cantidad debe ser mayor a 0"),
    workerId: id("Elige quién lo hizo"),
    areaId: z.string().max(64),
    /** "now": la hora la pone el servidor; `date` y `time` solo cuentan con "other". */
    when: z.enum(["now", "other"], "Elige cuándo fue"),
    date: z.string().max(10),
    time: z.string().max(5),
    observations: optText(500),
  })
  .superRefine((d, ctx) => {
    if (d.type === "SALIDA" && !d.areaId) ctx.addIssue({ code: "custom", path: ["areaId"], message: "Elige el área de uso" });
    if (d.when === "now") return;
    if (!isRealISO(d.date)) ctx.addIssue({ code: "custom", path: ["date"], message: "Fecha inválida" });
    if (!isTime(d.time)) ctx.addIssue({ code: "custom", path: ["time"], message: "Hora inválida" });
    if (!isRealISO(d.date) || !isTime(d.time)) return;
    if (d.date < minMovementDate())
      ctx.addIssue({ code: "custom", path: ["date"], message: `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días` });
    if (localToDate(d.date, d.time).getTime() > Date.now() + CLOCK_SKEW_MS)
      ctx.addIssue({ code: "custom", path: ["time"], message: "La fecha y hora no pueden ser futuras" });
  });
export type MovementInput = z.input<typeof movementSchema>;
/** Campos del asistente que pueden mostrar su propio error. */
export const MOVEMENT_FIELDS = ["chemicalId", "quantity", "workerId", "areaId", "date", "time", "observations"] as const;
export type MovementField = (typeof MOVEMENT_FIELDS)[number];

export const adjustSchema = z.object({
  moduleId: z.string().min(1),
  chemicalId: id("Elige el químico"),
  counted: amount.min(0, "Cantidad inválida"),
  reason: text(3, "Escribe el motivo", 500),
});

/* ───────────────────────── Filtros del listado ───────────────────────── */

export type ChemFilters = {
  view: "stock" | "log";
  from: string;
  to: string;
  chemical: string;
  worker: string;
  area: string;
  type: MovementTypeKey | "all";
  status: "ok" | "void";
};
export const EMPTY_CHEM_FILTERS: ChemFilters = { view: "stock", from: "", to: "", chemical: "", worker: "", area: "", type: "all", status: "ok" };
const FILTER_KEYS = Object.keys(EMPTY_CHEM_FILTERS) as (keyof ChemFilters)[];
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Lee los filtros de la URL; lo que no es válido se ignora. */
export function parseChemFilters(sp: Record<string, string | string[] | undefined>): ChemFilters {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const today = todayISO();
  const day = (k: string) => (isRealISO(get(k)) && get(k) <= today ? get(k) : "");
  const ref = (k: string) => (ID_RE.test(get(k)) ? get(k) : "");
  let from = day("from");
  let to = day("to");
  if (from && to && from > to) [from, to] = [to, from];
  return {
    view: get("view") === "log" ? "log" : "stock",
    from,
    to,
    chemical: ref("chemical"),
    worker: ref("worker"),
    area: ref("area"),
    type: Object.hasOwn(MOVEMENT_TYPES, get("type")) ? (get("type") as MovementTypeKey) : "all",
    status: get("status") === "void" ? "void" : "ok",
  };
}

export function chemFiltersToSearch(f: ChemFilters) {
  const sp = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k] && f[k] !== EMPTY_CHEM_FILTERS[k]) sp.set(k, f[k]);
  return sp.toString();
}
