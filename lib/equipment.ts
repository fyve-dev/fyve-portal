/**
 * FMTTO-03 Inspección diaria a equipos (módulo 15): reglas compartidas entre el asistente (cliente) y el servidor.
 * La lista de equipos vive en la base (EquipmentItem) y la administra un admin. Sin dependencias de servidor.
 */
import { z } from "./zod-es";
import { cleanText } from "./catalog";
import { isRealISO, todayISO } from "./entries";
import { FREQUENCY_KEYS, periodOf, periodStatus, type FrequencyKey, type PeriodStatus } from "./frequency";
import { isMonth, monthOf } from "./temperatures";

export const EQUIPMENT_FORMAT = "FMTTO-03";
export const EQUIPMENT_SLUG = "inspeccion-equipos";

/** Hasta cuántos días atrás se puede capturar. */
export const BACKDATE_DAYS = 31;

/** Folio completo: "FMTTO-03 · 000012". */
export const formatEquipmentFolio = (folio: number) => `${EQUIPMENT_FORMAT} · ${String(folio).padStart(6, "0")}`;

/** Acciones frecuentes: un toque las escribe en el campo. La primera es la que pide la nota del papel. */
export const CORRECTIVE_ACTIONS = ["Se reportó al supervisor en turno", "Se llamó al técnico", "Se reparó en el momento", "Se dejó fuera de uso", "Se programó la reparación"] as const;

/** Cumplimiento del papel (#R / total × 100): equipos que funcionan bien entre los revisados. Solo da 100 si todos están bien. */
export function compliance(results: readonly boolean[]): number | null {
  if (results.length === 0) return null;
  const ok = results.filter(Boolean).length;
  return ok === results.length ? 100 : Math.min(99, Math.round((ok / results.length) * 100));
}

/* ───────────────────────── Lo que no es diario ───────────────────────── */

export type Review = { date: string; ok: boolean };
export type ReviewStatus = PeriodStatus & {
  /** Día de la falla más reciente del periodo, si sigue siendo el último resultado: se ofrece revisarlo otra vez. */
  failedOn: string | null;
};

/** Estado de un equipo no diario en una fecha. Con falla también cuenta como revisado, pero se vuelve a ofrecer. */
export function reviewStatus(item: { frequency: FrequencyKey; trackedSince: string }, iso: string, reviews: readonly Review[], since: string | null): ReviewStatus {
  const status = periodStatus(
    item,
    iso,
    reviews.map((r) => r.date),
    since,
  );
  const { start, end } = periodOf(item.frequency, iso);
  const last = reviews.filter((r) => r.date >= start && r.date <= end).reduce<Review | null>((a, b) => (a && a.date > b.date ? a : b), null);
  return { ...status, failedOn: last && !last.ok && last.date < iso ? last.date : null };
}

/** ¿Toca ofrecerlo en esa fecha? */
export const isDue = (s: ReviewStatus) => !s.doneOn || !!s.failedOn;

/* ───────────────────────── Validación ───────────────────────── */

const note = z
  .string()
  .transform(cleanText)
  .pipe(z.string().max(500, "Máximo 500 caracteres"));
const frequency = z.enum(FREQUENCY_KEYS as [FrequencyKey, ...FrequencyKey[]], "Elige cada cuánto se revisa");

const rowSchema = z.object({
  itemId: z.string().min(1).max(60),
  /** Lo que decía la lista cuando se respondió: si un admin la cambió, hay que volver a confirmarlo. */
  name: z.string().max(200),
  frequency,
  ok: z.boolean(),
  observation: note,
  correctiveAction: note,
});

export const equipmentLogSchema = z
  .object({
    moduleId: z.string().min(1),
    date: z.string().refine(isRealISO, "Fecha inválida"),
    rows: z.array(rowSchema).min(1, "Revisa al menos un equipo").max(300),
  })
  .superRefine((d, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (d.date > todayISO()) issue(["date"], "La fecha no puede ser futura");
    if (new Set(d.rows.map((r) => r.itemId)).size !== d.rows.length) issue(["rows"], "Un equipo aparece dos veces");
    d.rows.forEach((r, i) => {
      if (r.ok) return;
      if (!r.observation) issue(["rows", i, "observation"], "Describe qué pasó");
      if (!r.correctiveAction) issue(["rows", i, "correctiveAction"], "Escribe la acción correctiva");
    });
  });
export type EquipmentLogInput = z.input<typeof equipmentLogSchema>;

type Listed = { id: string; name: string; frequency: FrequencyKey };

/** Motivo por el que lo capturado ya no coincide con la lista vigente (cambió mientras se llenaba), o null. */
export function rowsMismatch(items: Listed[], rows: { itemId: string; name: string; frequency: FrequencyKey }[]): string | null {
  const byId = new Map(items.map((i) => [i.id, i]));
  if (rows.some((r) => !byId.has(r.itemId))) return "Un equipo ya no está en la lista.";
  const changed = rows.map((r) => ({ r, item: byId.get(r.itemId)! })).find(({ r, item }) => item.name !== r.name || item.frequency !== r.frequency);
  if (changed) return `Vuelve a confirmar: ${changed.item.name}.`;
  const answered = new Set(rows.map((r) => r.itemId));
  const missing = items.find((i) => i.frequency === "DIARIO" && !answered.has(i.id));
  return missing ? `Falta revisar: ${missing.name}.` : null;
}

export const equipmentItemSchema = z.object({
  name: z.string().transform(cleanText).pipe(z.string().min(2, "Escribe el nombre del equipo").max(100, "Máximo 100 caracteres")),
  frequency,
});
export type EquipmentItemInput = z.input<typeof equipmentItemSchema>;

/* ───────────────────────── Filtros del listado ───────────────────────── */

export const EQUIPMENT_STATUS = { all: "Todos", issues: "Con fallas", void: "Anulados" } as const;
export type EquipmentStatusKey = keyof typeof EQUIPMENT_STATUS;

export type EquipmentFilters = { view: "list" | "month"; month: string; from: string; to: string; status: EquipmentStatusKey };
export const EMPTY_EQUIPMENT_FILTERS: EquipmentFilters = { view: "list", month: "", from: "", to: "", status: "all" };

/** Lee los filtros de la URL; lo que no es válido se ignora. */
export function parseEquipmentFilters(sp: Record<string, string | string[] | undefined>): EquipmentFilters {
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
    status: Object.hasOwn(EQUIPMENT_STATUS, status) ? (status as EquipmentStatusKey) : "all",
  };
}

export function equipmentFiltersToSearch(f: EquipmentFilters) {
  const sp = new URLSearchParams();
  for (const k of Object.keys(EMPTY_EQUIPMENT_FILTERS) as (keyof EquipmentFilters)[]) if (f[k] && f[k] !== EMPTY_EQUIPMENT_FILTERS[k]) sp.set(k, f[k]);
  return sp.toString();
}
