/**
 * FCAL-02 Buenas prácticas de manufactura (chequeo preoperativo de trabajadores):
 * constantes y reglas compartidas entre el asistente (cliente) y las acciones del servidor.
 * Sin dependencias de servidor.
 */
import { z } from "./zod-es";
import { cleanText } from "./catalog";
import { formatISODate, isoToDate, isRealISO, todayISO } from "./entries";

export const HYGIENE_FORMAT = "FCAL-02";
export const HYGIENE_SLUG = "buenas-practicas";

/** Los 7 rubros del formato, en el orden del papel. `short` = encabezado de la cuadrícula. */
export const CRITERIA = {
  clean: { label: "Correctamente aseado", short: "Aseo" },
  healthy: { label: "Sin lesiones y/o enfermedad", short: "Salud" },
  uniformPpe: { label: "Uniforme limpio, completo y EPP", short: "Uniforme" },
  noJewelry: { label: "Sin maquillaje / sin joyería", short: "Joyería" },
  handWashing: { label: "Lavado de manos", short: "Manos" },
  hairnetMask: { label: "Cofia y cubrebocas", short: "Cofia" },
  shortNails: { label: "Uñas cortas, sin decoración", short: "Uñas" },
} as const;
export type CriterionKey = keyof typeof CRITERIA;
export const CRITERIA_KEYS = Object.keys(CRITERIA) as CriterionKey[];

/** Texto del pie del formato en papel. */
export const UNIFORM_NOTE = "El uniforme completo conlleva zapato cerrado, sin shorts ni roturas.";
export const RULES_NOTE =
  "Todo personal operativo que ingrese a planta debe cumplir los criterios del reglamento interno. Si no, se levanta observación y acción correctiva/preventiva; si reincide, se notifica para acta administrativa o sanción.";

/** Acciones frecuentes: un toque las escribe en el campo. */
export const CORRECTIVE_ACTIONS = [
  "Se corrigió en el momento",
  "Se retiró la joyería / maquillaje",
  "Se le dio uniforme / EPP",
  "Se envió a lavarse / asearse",
  "No se le permitió entrar a planta",
  "Se notificó a RH / supervisor",
] as const;

/** Reincidencia: se avisa si tuvo una observación en los días anteriores a la fecha de la revisión. */
export const REINCIDENCE_DAYS = 30;

/** Hasta cuántos días atrás se puede capturar una revisión desde el asistente. */
export const BACKDATE_DAYS = 60;

/** Folio completo: "FCAL-02 · 000012". */
export const formatHygieneFolio = (folio: number) => `${HYGIENE_FORMAT} · ${String(folio).padStart(6, "0")}`;

/** "Sábado 12 de diciembre" (con año si se pide): solo la primera letra en mayúscula. */
export function longDate(iso: string, withYear = false) {
  const s = formatISODate(iso, { weekday: "long", day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}) }).replace(",", "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Día de la semana (0 = lunes … 6 = domingo) de una fecha ISO. */
export const weekdayIndex = (iso: string) => (isoToDate(iso).getUTCDay() + 6) % 7;

export const addDays = (iso: string, n: number) => new Date(isoToDate(iso).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** Lunes a domingo de la semana de `iso` (ISO). */
export function weekDays(iso: string) {
  const monday = addDays(iso, -weekdayIndex(iso));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Lunes de la semana anterior / siguiente. */
export const shiftWeek = (iso: string, weeks: number) => addDays(weekDays(iso)[0], weeks * 7);

/** Iniciales para el avatar: "Juan Pérez López" → "JP". */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/* ───────────────────────── Validación ───────────────────────── */

export const workerNameSchema = z
  .string()
  .transform(cleanText)
  .pipe(z.string().min(3, "Escribe el nombre completo").max(80, "Máximo 80 caracteres"));

const note = (max: number) =>
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(max, `Máximo ${max} caracteres`));

export const hygieneRowSchema = z.object({
  workerId: z.string().min(1).max(64),
  clean: z.boolean(),
  healthy: z.boolean(),
  uniformPpe: z.boolean(),
  noJewelry: z.boolean(),
  handWashing: z.boolean(),
  hairnetMask: z.boolean(),
  shortNails: z.boolean(),
  observation: note(500),
  correctiveAction: note(500),
});
export type HygieneRowInput = z.input<typeof hygieneRowSchema>;

export const rowConforms = (r: Record<CriterionKey, boolean>) => CRITERIA_KEYS.every((k) => r[k]);

export const hygieneSchema = z
  .object({
    moduleId: z.string().min(1),
    date: z.string().refine(isRealISO, "Fecha inválida"),
    rows: z.array(hygieneRowSchema).min(1, "Marca al menos un trabajador presente").max(80, "Máximo 80 trabajadores"),
  })
  .superRefine((d, ctx) => {
    if (d.date > todayISO()) ctx.addIssue({ code: "custom", path: ["date"], message: "La fecha no puede ser futura" });
    const seen = new Set<string>();
    d.rows.forEach((r, i) => {
      if (seen.has(r.workerId)) ctx.addIssue({ code: "custom", path: ["rows", i, "workerId"], message: "Un trabajador aparece dos veces" });
      seen.add(r.workerId);
      if (rowConforms(r)) return;
      if (!r.observation) ctx.addIssue({ code: "custom", path: ["rows", i, "observation"], message: "Describe qué no cumplió" });
      if (!r.correctiveAction)
        ctx.addIssue({ code: "custom", path: ["rows", i, "correctiveAction"], message: "Escribe la acción correctiva o preventiva" });
    });
  });
export type HygieneInput = z.input<typeof hygieneSchema>;

/* ───────────────────────── Filtros del listado ───────────────────────── */

export const HYGIENE_STATUS = {
  all: "Todas",
  obs: "Observaciones",
  void: "Anuladas",
} as const;
export type HygieneStatusKey = keyof typeof HYGIENE_STATUS;

export type HygieneFilters = {
  view: "list" | "week";
  /** Cualquier día de la semana que se muestra en la vista semanal. */
  week: string;
  from: string;
  to: string;
  status: HygieneStatusKey;
};

export const EMPTY_HYGIENE_FILTERS: HygieneFilters = { view: "list", week: "", from: "", to: "", status: "all" };
const FILTER_KEYS = Object.keys(EMPTY_HYGIENE_FILTERS) as (keyof HygieneFilters)[];

/** Lee los filtros de la URL; lo que no es válido se ignora. */
export function parseHygieneFilters(sp: Record<string, string | string[] | undefined>): HygieneFilters {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const today = todayISO();
  const day = (k: string) => (isRealISO(get(k)) && get(k) <= today ? get(k) : "");
  let from = day("from");
  let to = day("to");
  if (from && to && from > to) [from, to] = [to, from];
  const status = get("status");
  return {
    view: get("view") === "week" ? "week" : "list",
    week: day("week"),
    from,
    to,
    status: Object.hasOwn(HYGIENE_STATUS, status) ? (status as HygieneStatusKey) : "all",
  };
}

export function hygieneFiltersToSearch(f: HygieneFilters) {
  const sp = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k] && f[k] !== EMPTY_HYGIENE_FILTERS[k]) sp.set(k, f[k]);
  return sp.toString();
}
