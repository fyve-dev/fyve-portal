/**
 * FCAL-07 Revisión de cloro residual y pH en agua (módulo 06):
 * niveles, límites y reglas compartidas entre el asistente (cliente) y las acciones del servidor.
 * Sin dependencias de servidor.
 */
import { z } from "./zod-es";
import { cleanText } from "./catalog";
import { isRealISO, todayISO } from "./entries";
import { inRange, isMonth, monthOf } from "./temperatures";

export const WATER_FORMAT = "FCAL-07";
export const WATER_SLUG = "cloro";
/** Instrumento impreso en el formato; se copia en cada registro. */
export const WATER_INSTRUMENT = "Kit analizador de cloro Avogadro";

/** Lo que puede marcar el kit (ppm), de mayor a menor como en el papel. */
export const CHLORINE_LEVELS = [3, 1.5, 1, 0.5, 0.2, 0] as const;

export type Range = { min: number; max: number };
/** Rango aceptable de cloro residual en ppm, límites incluidos. Confirmado por el usuario. */
export const CHLORINE_LIMITS: Range = { min: 0.2, max: 1.5 };
/** Rango aceptable de pH, límites incluidos (agua potable; pendiente de confirmar con el cliente). */
export const PH_LIMITS: Range = { min: 6.5, max: 8.5 };

/** Escala de pH: lo que queda fuera es un error de dedo. */
export const PH_MIN = 0;
export const PH_MAX = 14;
export const PH_DECIMALS = 2;

export const chlorineOk = (ppm: number) => inRange(CHLORINE_LIMITS, ppm);
export const phOk = (ph: number) => inRange(PH_LIMITS, ph);

export const formatPpm = (n: number) => `${n} ppm`;
/** "0.2 a 1.5". */
export const formatRange = (r: Range) => `${r.min} a ${r.max}`;

/** Folio completo: "FCAL-07 · 000012". */
export const formatWaterFolio = (folio: number) => `${WATER_FORMAT} · ${String(folio).padStart(6, "0")}`;

/** Acciones frecuentes: un toque las escribe en el campo. */
export const CORRECTIVE_ACTIONS = [
  "Se ajustó la dosificación de cloro",
  "Se volverá a medir en 30 min",
  "Se suspendió el uso del agua",
  "Se reportó a mantenimiento",
] as const;

/** Hasta cuántos días atrás se puede capturar. */
export const BACKDATE_DAYS = 31;

/** Texto del teclado → pH (o null si está vacío o incompleto, como "7."). */
export function parsePhText(s: string): number | null {
  return /^\d{1,2}(\.\d{1,2})?$/.test(s) ? Number(s) : null;
}

/** invalid = fuera de la escala (error de dedo): no cuenta como capturado. */
export type PhState = "pending" | "ok" | "bad" | "invalid";
export function phState(text: string): PhState {
  const n = parsePhText(text);
  if (n === null) return "pending";
  if (n < PH_MIN || n > PH_MAX) return "invalid";
  return phOk(n) ? "ok" : "bad";
}

/* ───────────────────────── Validación ───────────────────────── */

const note = z
  .string()
  .transform(cleanText)
  .pipe(z.string().max(500, "Máximo 500 caracteres"));

export const waterSchema = z
  .object({
    moduleId: z.string().min(1),
    date: z.string().refine(isRealISO, "Fecha inválida"),
    chlorinePpm: z.number().refine((n) => (CHLORINE_LEVELS as readonly number[]).includes(n), "Elige uno de los valores del kit"),
    ph: z
      .number()
      .min(PH_MIN, `El pH va de ${PH_MIN} a ${PH_MAX}`)
      .max(PH_MAX, `El pH va de ${PH_MIN} a ${PH_MAX}`)
      .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Usa dos decimales como máximo"),
    observation: note,
    correctiveAction: note,
  })
  .superRefine((d, ctx) => {
    if (d.date > todayISO()) ctx.addIssue({ code: "custom", path: ["date"], message: "La fecha no puede ser futura" });
    if (chlorineOk(d.chlorinePpm) && phOk(d.ph)) return;
    if (!d.observation) ctx.addIssue({ code: "custom", path: ["observation"], message: "Describe qué pasó" });
    if (!d.correctiveAction) ctx.addIssue({ code: "custom", path: ["correctiveAction"], message: "Escribe la acción correctiva" });
  });
export type WaterInput = z.input<typeof waterSchema>;

/* ───────────────────────── Filtros del listado ───────────────────────── */

export const WATER_STATUS = { all: "Todas", dev: "Desviaciones", void: "Anuladas" } as const;
export type WaterStatusKey = keyof typeof WATER_STATUS;

export type WaterFilters = {
  view: "list" | "month";
  month: string;
  from: string;
  to: string;
  status: WaterStatusKey;
};
export const EMPTY_WATER_FILTERS: WaterFilters = { view: "list", month: "", from: "", to: "", status: "all" };
const FILTER_KEYS = Object.keys(EMPTY_WATER_FILTERS) as (keyof WaterFilters)[];

/** Lee los filtros de la URL; lo que no es válido se ignora. */
export function parseWaterFilters(sp: Record<string, string | string[] | undefined>): WaterFilters {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const today = todayISO();
  const day = (k: string) => (isRealISO(get(k)) && get(k) <= today ? get(k) : "");
  let from = day("from");
  let to = day("to");
  if (from && to && from > to) [from, to] = [to, from];
  const status = get("status");
  return {
    view: get("view") === "month" ? "month" : "list",
    month: isMonth(get("month")) && get("month") <= monthOf(today) ? get("month") : "",
    from,
    to,
    status: Object.hasOwn(WATER_STATUS, status) ? (status as WaterStatusKey) : "all",
  };
}

export function waterFiltersToSearch(f: WaterFilters) {
  const sp = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k] && f[k] !== EMPTY_WATER_FILTERS[k]) sp.set(k, f[k]);
  return sp.toString();
}
