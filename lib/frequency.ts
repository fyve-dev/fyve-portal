/**
 * Listas de revisión con frecuencia (limpieza FCAL-14/15/16 y equipos FMTTO-03): periodos de calendario,
 * qué está pendiente o atrasado y cómo era la lista en el pasado. Sin dependencias de servidor.
 */
import { formatISODate, isoToDate, todayISO } from "./entries";
import { addDays, weekDays } from "./hygiene";
import { monthDays, monthOf } from "./temperatures";

/* ───────────────────────── Frecuencias y periodos ───────────────────────── */

export type FrequencyKey = "DIARIO" | "SEMANAL" | "QUINCENAL" | "MENSUAL";
export const FREQUENCIES: Record<FrequencyKey, { label: string; hint: string; current: string; previous: string }> = {
  DIARIO: { label: "Diario", hint: "Se pide todos los días", current: "hoy", previous: "ayer" },
  SEMANAL: { label: "Semanal", hint: "Una vez de lunes a domingo", current: "esta semana", previous: "la semana pasada" },
  QUINCENAL: { label: "Quincenal", hint: "Una vez del 1 al 15 y otra del 16 al fin de mes", current: "esta quincena", previous: "la quincena pasada" },
  MENSUAL: { label: "Mensual", hint: "Una vez por mes", current: "este mes", previous: "el mes pasado" },
};
export const FREQUENCY_KEYS = Object.keys(FREQUENCIES) as FrequencyKey[];

/** Periodo de calendario que contiene a `iso`. */
export function periodOf(frequency: FrequencyKey, iso: string): { start: string; end: string } {
  if (frequency === "DIARIO") return { start: iso, end: iso };
  if (frequency === "SEMANAL") {
    const days = weekDays(iso);
    return { start: days[0], end: days[6] };
  }
  const month = monthOf(iso);
  const last = monthDays(month).at(-1)!;
  if (frequency === "MENSUAL") return { start: `${month}-01`, end: last };
  return Number(iso.slice(8)) <= 15 ? { start: `${month}-01`, end: `${month}-15` } : { start: `${month}-16`, end: last };
}

export type PeriodStatus = {
  /** Día en que ya se hizo dentro del periodo de la fecha (null = sigue pendiente). */
  doneOn: string | null;
  /** Último día del periodo. */
  due: string;
  /** Tampoco se hizo en el periodo anterior completo. */
  overdue: boolean;
};

/**
 * Estado de una actividad no diaria en la fecha del registro.
 * `since` = primer registro del formulario (o del departamento): antes no se llevaba en el portal y no cuenta como atraso;
 * tampoco los periodos anteriores a que la actividad se exigiera (`trackedSince`).
 */
export function periodStatus(
  item: { frequency: FrequencyKey; trackedSince: string },
  iso: string,
  doneDates: readonly string[],
  since: string | null,
): PeriodStatus {
  const now = periodOf(item.frequency, iso);
  const within = (p: { start: string; end: string }) => doneDates.find((d) => d >= p.start && d <= p.end) ?? null;
  const doneOn = within(now);
  const before = periodOf(item.frequency, addDays(now.start, -1));
  const counts = !!since && before.start >= since && before.start >= item.trackedSince;
  return { doneOn, due: now.end, overdue: !doneOn && counts && !within(before) };
}

/** Desde cuándo hay que leer lo hecho para evaluar cualquier fecha ≥ `iso` (mes anterior completo). */
export const historyStart = (iso: string) => periodOf("MENSUAL", addDays(periodOf("MENSUAL", iso).start, -1)).start;

/** "vence hoy" / "vence el sáb 19 dic". */
export function dueLabel(due: string, date: string) {
  if (due === date) return date === todayISO() ? "vence hoy" : "vence ese día";
  return `vence el ${formatISODate(due, { weekday: "short", day: "numeric", month: "short" }).replace(",", "")}`;
}

/** El papel no tiene columna para los domingos: se pueden capturar, pero no cuentan como faltantes. */
export const isSunday = (iso: string) => isoToDate(iso).getUTCDay() === 0;

/** Identifica una actividad o equipo tal como se mostró: si cambia su nombre o frecuencia, la respuesta anterior ya no vale. */
export const answerKey = (i: { id: string; name: string; frequency: FrequencyKey }) => `${i.id}|${i.frequency}|${i.name}`;

/* ───────────────────────── Lista vigente en el pasado ───────────────────────── */

export type ItemState = { name: string; frequency: FrequencyKey; active: boolean };
/** Cambio de una actividad en la bitácora: `before` trae solo los campos que cambiaron, con su valor anterior. */
export type ItemChange = { at: Date; before: Partial<ItemState> };

/** Cómo estaba una actividad o equipo en un momento dado, deshaciendo los cambios posteriores. null = no existía o estaba quitada. */
export function itemAt(item: ItemState & { createdAt: Date }, changes: readonly ItemChange[], at: Date): ItemState | null {
  if (item.createdAt > at) return null;
  const state: ItemState = { name: item.name, frequency: item.frequency, active: item.active };
  for (const c of [...changes].sort((a, b) => b.at.getTime() - a.at.getTime())) if (c.at > at) Object.assign(state, c.before);
  return state.active ? state : null;
}
