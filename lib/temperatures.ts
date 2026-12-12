/**
 * FCAL-05 Registro de temperaturas de cámaras frías y equipos (módulo 06):
 * equipos, límites y reglas compartidas entre el asistente (cliente) y las acciones del servidor.
 * Sin dependencias de servidor.
 */
import { z } from "./zod-es";
import { cleanText } from "./catalog";
import { formatISODate, isoToDate, isRealISO, TIME_ZONE, todayISO } from "./entries";

export const TEMP_FORMAT = "FCAL-05";
export const TEMP_SLUG = "temperaturas";

/** Rondas del día, como en el papel (6 y 12 horas). */
export const SLOTS = { 6: "6:00", 12: "12:00" } as const;
export type Slot = 6 | 12;
export const SLOT_VALUES: Slot[] = [6, 12];
export const isSlot = (n: unknown): n is Slot => n === 6 || n === 12;

/** Antes de las 9:00 (hora de Monterrey) se sugiere la ronda de las 6; después, la de las 12. */
export function defaultSlot(now = new Date()): Slot {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE,
      hour: "numeric",
      hourCycle: "h23",
    }).format(now),
  );
  return hour < 9 ? 6 : 12;
}

export type UnitKind = "camara" | "refri" | "congelador";

/** Límites aceptables (°C) por tipo de equipo. `null` = sin límite de ese lado. Confirmados por el cliente. */
export const LIMITS: Record<UnitKind, { min: number | null; max: number | null }> = {
  camara: { min: 0, max: 8 },
  refri: { min: 0, max: 8 },
  congelador: { min: null, max: -4 },
};

/** Escala de la gráfica mensual (la misma del papel). */
export const CHART_SCALE: Record<UnitKind, { min: number; max: number }> = {
  camara: { min: 0, max: 12 },
  refri: { min: 0, max: 12 },
  congelador: { min: -20, max: 0 },
};

export const KIND_LABEL: Record<UnitKind, string> = {
  camara: "Cámaras frías",
  refri: "Refrigeradores",
  congelador: "Congelador",
};

export type ColdUnit = {
  key: string;
  name: string;
  short: string;
  location: string;
  kind: UnitKind;
};

/** Los 8 equipos, en el orden de las pestañas del Excel. La clave nunca cambia (une el historial). */
export const COLD_UNITS: readonly ColdUnit[] = [
  {
    key: "camara-1",
    name: "Cámara 1",
    short: "C1",
    location: "Primer piso",
    kind: "camara",
  },
  {
    key: "camara-2",
    name: "Cámara 2",
    short: "C2",
    location: "Primer piso",
    kind: "camara",
  },
  {
    key: "camara-3",
    name: "Cámara 3",
    short: "C3",
    location: "Sótano",
    kind: "camara",
  },
  {
    key: "camara-4",
    name: "Cámara 4",
    short: "C4",
    location: "Sótano",
    kind: "camara",
  },
  {
    key: "refri-1",
    name: "Refri 1",
    short: "R1",
    location: "Primer piso",
    kind: "refri",
  },
  {
    key: "refri-2",
    name: "Refri 2",
    short: "R2",
    location: "Sótano",
    kind: "refri",
  },
  {
    key: "refri-3",
    name: "Refri 3",
    short: "R3",
    location: "Sótano",
    kind: "refri",
  },
  {
    key: "congelador-1",
    name: "Congelador 1",
    short: "CG1",
    location: "Sótano",
    kind: "congelador",
  },
];
export const UNIT_KEYS = COLD_UNITS.map((u) => u.key);
export const unitByKey = (key: string) => COLD_UNITS.find((u) => u.key === key);
export const limitsOf = (u: ColdUnit) => LIMITS[u.kind];

/** ¿La temperatura está dentro del rango del equipo? (límites incluidos) */
export function inRange(limits: { min: number | null; max: number | null }, t: number) {
  return (limits.min === null || t >= limits.min) && (limits.max === null || t <= limits.max);
}

/** "0 a 8 °C" / "−4 °C o menos". */
export function rangeLabel(limits: { min: number | null; max: number | null }) {
  const { min, max } = limits;
  if (min !== null && max !== null) return `${fmt(min)} a ${fmt(max)} °C`;
  if (max !== null) return `${fmt(max)} °C o menos`;
  if (min !== null) return `${fmt(min)} °C o más`;
  return "Sin límite";
}

/** Número con signo menos tipográfico y coma decimal mexicana (punto). */
const fmt = (n: number) => (n < 0 ? `−${String(Math.abs(n))}` : String(n));

/** "4.5 °C", "−18 °C". */
export const formatTemp = (t: number) => `${fmt(Math.round(t * 10) / 10)} °C`;

/** Folio completo: "FCAL-05 · 000012". */
export const formatTempFolio = (folio: number) => `${TEMP_FORMAT} · ${String(folio).padStart(6, "0")}`;

/** Acciones frecuentes: un toque las escribe en el campo. */
export const CORRECTIVE_ACTIONS = [
  "Se ajustó el termostato",
  "Se cerró bien la puerta",
  "Se reubicó el producto",
  "Se reportó a mantenimiento",
  "Se volverá a medir en 30 min",
] as const;

/** Hasta cuántos días atrás se puede capturar una ronda desde el asistente. */
export const BACKDATE_DAYS = 31;

/** Rango físico razonable de un termómetro de cámara (evita errores de dedo como 45). */
export const TEMP_MIN = -30;
export const TEMP_MAX = 30;

/* ───────────────────────── Validación ───────────────────────── */

const note = (max: number) =>
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(max, `Máximo ${max} caracteres`));

export const readingSchema = z.object({
  unitKey: z.string().min(1).max(40),
  /** null cuando el equipo está fuera de servicio. Un decimal como máximo. */
  tempC: z
    .number()
    .min(TEMP_MIN, `La temperatura mínima es ${TEMP_MIN} °C`)
    .max(TEMP_MAX, `La temperatura máxima es ${TEMP_MAX} °C`)
    .refine((n) => Math.abs(n * 10 - Math.round(n * 10)) < 1e-6, "Usa un decimal como máximo")
    .nullable(),
  outOfService: z.boolean(),
  observation: note(500),
  correctiveAction: note(500),
});
export type ReadingInput = z.input<typeof readingSchema>;

/** ¿La lectura cumple? Fuera de servicio nunca cumple (pide explicación). */
export function readingConforms(r: { unitKey: string; tempC: number | null; outOfService: boolean }) {
  const u = unitByKey(r.unitKey);
  if (!u || r.outOfService || r.tempC === null) return false;
  return inRange(limitsOf(u), r.tempC);
}

export const tempLogSchema = z
  .object({
    moduleId: z.string().min(1),
    date: z.string().refine(isRealISO, "Fecha inválida"),
    slot: z.number().refine(isSlot, "Elige la ronda de las 6:00 o de las 12:00"),
    readings: z.array(readingSchema).max(COLD_UNITS.length + 2),
  })
  .superRefine((d, ctx) => {
    if (d.date > todayISO())
      ctx.addIssue({
        code: "custom",
        path: ["date"],
        message: "La fecha no puede ser futura",
      });
    const seen = new Set<string>();
    d.readings.forEach((r, i) => {
      if (!unitByKey(r.unitKey))
        ctx.addIssue({
          code: "custom",
          path: ["readings", i, "unitKey"],
          message: "Equipo desconocido",
        });
      if (seen.has(r.unitKey))
        ctx.addIssue({
          code: "custom",
          path: ["readings", i, "unitKey"],
          message: "Un equipo aparece dos veces",
        });
      seen.add(r.unitKey);
      if (r.outOfService !== (r.tempC === null))
        ctx.addIssue({
          code: "custom",
          path: ["readings", i, "tempC"],
          message: `Anota la temperatura de ${unitByKey(r.unitKey)?.name ?? "el equipo"}`,
        });
      if (readingConforms(r)) return;
      if (!r.observation)
        ctx.addIssue({
          code: "custom",
          path: ["readings", i, "observation"],
          message: "Describe qué pasó",
        });
      if (!r.correctiveAction)
        ctx.addIssue({
          code: "custom",
          path: ["readings", i, "correctiveAction"],
          message: "Escribe la acción correctiva",
        });
    });
    const missing = COLD_UNITS.find((u) => !seen.has(u.key));
    if (missing)
      ctx.addIssue({
        code: "custom",
        path: ["readings"],
        message: `Falta la lectura de ${missing.name}`,
      });
  });
export type TempLogInput = z.input<typeof tempLogSchema>;

/** Texto de un campo numérico del teclado → número (o null si está vacío / incompleto). */
export function parseTempText(s: string): number | null {
  if (!/^-?\d+(\.\d)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/* ───────────────────────── Fechas ───────────────────────── */

/** "Sábado 12 de diciembre" (con año si se pide). */
export function longDate(iso: string, withYear = false) {
  const s = formatISODate(iso, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
  }).replace(",", "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "2026-12" del día dado. */
export const monthOf = (iso: string) => iso.slice(0, 7);
export const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

/** Días del mes "YYYY-MM" en ISO. */
export function monthDays(month: string) {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** "Diciembre 2026". */
export function monthLabel(month: string) {
  const s = new Intl.DateTimeFormat("es-MX", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(isoToDate(`${month}-01`));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Iniciales (como en el papel): "Juan Pérez López" → "JP". */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/* ───────────────────────── Filtros del listado ───────────────────────── */

export const TEMP_STATUS = {
  all: "Todas",
  dev: "Desviaciones",
  void: "Anuladas",
} as const;
export type TempStatusKey = keyof typeof TEMP_STATUS;

export type TempFilters = {
  view: "list" | "month";
  month: string;
  from: string;
  to: string;
  status: TempStatusKey;
};

export const EMPTY_TEMP_FILTERS: TempFilters = {
  view: "list",
  month: "",
  from: "",
  to: "",
  status: "all",
};
const FILTER_KEYS = Object.keys(EMPTY_TEMP_FILTERS) as (keyof TempFilters)[];

/** Lee los filtros de la URL; lo que no es válido se ignora. */
export function parseTempFilters(sp: Record<string, string | string[] | undefined>): TempFilters {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const today = todayISO();
  const day = (k: string) => (isRealISO(get(k)) && get(k) <= today ? get(k) : "");
  let from = day("from");
  let to = day("to");
  if (from && to && from > to) [from, to] = [to, from];
  const month = isMonth(get("month")) && get("month") <= monthOf(today) ? get("month") : "";
  const status = get("status");
  return {
    view: get("view") === "month" ? "month" : "list",
    month,
    from,
    to,
    status: Object.hasOwn(TEMP_STATUS, status) ? (status as TempStatusKey) : "all",
  };
}

export function tempFiltersToSearch(f: TempFilters) {
  const sp = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k] && f[k] !== EMPTY_TEMP_FILTERS[k]) sp.set(k, f[k]);
  return sp.toString();
}
