/**
 * FCAL-14 / 15 / 16 Checklist de limpieza y sanitización (módulo 06):
 * departamentos, áreas, frecuencias y reglas compartidas entre el asistente (cliente) y el servidor.
 * Las actividades de cada área viven en la base (CleaningItem) y las administra un admin.
 * Sin dependencias de servidor.
 */
import { z } from "./zod-es";
import { cleanText } from "./catalog";
import { isRealISO, todayISO } from "./entries";
import { FREQUENCY_KEYS, type FrequencyKey } from "./frequency";
import { isMonth, monthOf } from "./temperatures";

// Frecuencias, periodos y lista vigente: compartidos con la inspección de equipos (FMTTO-03).
export * from "./frequency";

export const CLEANING_SLUG = "limpieza";

export type DepartmentKey = "VENTA_GENERAL" | "FOOD_SERVICE" | "ADMINISTRACION";
export type Area = { key: string; name: string };

/** Departamentos y áreas fijos, en el orden del papel. Las claves nunca cambian (unen el historial). */
export const DEPARTMENTS: Record<DepartmentKey, { label: string; place: string; formatCode: string; areas: readonly Area[] }> = {
  VENTA_GENERAL: {
    label: "Venta general",
    place: "Piso",
    formatCode: "FCAL-14",
    areas: [
      { key: "aduana-sanitaria", name: "Aduana sanitaria" },
      { key: "operacion", name: "Operación" },
      { key: "caseta-facturacion", name: "Caseta facturación" },
      { key: "elevador", name: "Elevador" },
      { key: "camara-1", name: "Cámara fría 1" },
      { key: "camara-2", name: "Cámara fría 2" },
      { key: "rampas", name: "Rampas" },
    ],
  },
  FOOD_SERVICE: {
    label: "Food Service",
    place: "Sótano",
    formatCode: "FCAL-15",
    areas: [
      { key: "estacion-sanitizacion", name: "Estación sanitización" },
      { key: "produccion", name: "Producción" },
      { key: "estacion-facturacion", name: "Estación de facturación" },
      { key: "nicho-elevador", name: "Nicho elevador" },
      { key: "camara-3", name: "Cámara fría 3" },
      { key: "camara-4", name: "Cámara fría 4" },
    ],
  },
  ADMINISTRACION: {
    label: "Administración",
    place: "Oficinas, comedor y baños",
    formatCode: "FCAL-16",
    areas: [
      { key: "pasillo", name: "Pasillo" },
      { key: "administracion", name: "Administración" },
      { key: "comedor", name: "Comedor" },
      { key: "estacionamiento", name: "Estacionamiento" },
      { key: "bano-administrativo", name: "Baño administrativo" },
      { key: "bano-operativo", name: "Baño operativo" },
    ],
  },
};
export const DEPARTMENT_KEYS = Object.keys(DEPARTMENTS) as DepartmentKey[];
export const isDepartment = (s: unknown): s is DepartmentKey => typeof s === "string" && Object.hasOwn(DEPARTMENTS, s);
export const findArea = (department: DepartmentKey, areaKey: string) => DEPARTMENTS[department].areas.find((a) => a.key === areaKey);

/** Agrupa por área en el orden del papel; un área desconocida queda al final. Omite las vacías. */
export function groupByArea<T extends { areaKey: string }>(department: DepartmentKey, rows: T[]) {
  const { areas } = DEPARTMENTS[department];
  const unknown = [...new Set(rows.map((r) => r.areaKey))].filter((k) => !areas.some((a) => a.key === k));
  return [...areas, ...unknown.map((key) => ({ key, name: key }))]
    .map((area) => ({ area, rows: rows.filter((r) => r.areaKey === area.key) }))
    .filter((g) => g.rows.length > 0);
}

/** Hasta cuántos días atrás se puede capturar. */
export const BACKDATE_DAYS = 31;

/** Folio completo: "FCAL-14 · 000012". */
export const formatCleaningFolio = (formatCode: string, folio: number) => `${formatCode} · ${String(folio).padStart(6, "0")}`;

/** Acciones frecuentes: un toque las escribe en el campo. */
export const CORRECTIVE_ACTIONS = ["Se limpió en el momento", "Se programó para hoy", "Se asignó a otra persona", "Se pidió material de limpieza", "Se habló con el responsable"] as const;

/* ───────────────────────── Validación ───────────────────────── */

const note = z
  .string()
  .transform(cleanText)
  .pipe(z.string().max(500, "Máximo 500 caracteres"));

const rowSchema = z.object({
  itemId: z.string().min(1).max(60),
  /** Lo que decía la actividad cuando se respondió: si un admin la cambió, hay que volver a confirmarla. */
  name: z.string().max(200),
  frequency: z.enum(FREQUENCY_KEYS as [FrequencyKey, ...FrequencyKey[]]),
  done: z.boolean(),
  observation: note,
  correctiveAction: note,
});

export const cleaningLogSchema = z
  .object({
    moduleId: z.string().min(1),
    department: z.enum(DEPARTMENT_KEYS as [DepartmentKey, ...DepartmentKey[]], "Elige el departamento"),
    date: z.string().refine(isRealISO, "Fecha inválida"),
    rows: z.array(rowSchema).min(1, "Marca al menos una actividad").max(300),
    workerIds: z.array(z.string().min(1).max(60)).max(100),
  })
  .superRefine((d, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (d.date > todayISO()) issue(["date"], "La fecha no puede ser futura");
    if (new Set(d.rows.map((r) => r.itemId)).size !== d.rows.length) issue(["rows"], "Una actividad aparece dos veces");
    if (new Set(d.workerIds).size !== d.workerIds.length) issue(["workerIds"], "Un trabajador aparece dos veces");
    d.rows.forEach((r, i) => {
      if (r.done) return;
      if (!r.observation) issue(["rows", i, "observation"], "Describe por qué no se realizó");
      if (!r.correctiveAction) issue(["rows", i, "correctiveAction"], "Escribe la acción correctiva");
    });
    // Si no se hizo nada, nadie limpió.
    const anyDone = d.rows.some((r) => r.done);
    if (anyDone && d.workerIds.length === 0) issue(["workerIds"], "Elige quién limpió");
    if (!anyDone && d.workerIds.length > 0) issue(["workerIds"], "No se realizó nada: no puede haber quien limpió");
  });
export type CleaningLogInput = z.input<typeof cleaningLogSchema>;

/**
 * Compara lo capturado con la lista vigente del departamento. Devuelve el motivo si ya no coincide
 * (la lista cambió mientras se llenaba) o null si todo está bien.
 */
export function rowsMismatch(
  items: { id: string; name: string; frequency: FrequencyKey }[],
  rows: { itemId: string; name: string; frequency: FrequencyKey; done: boolean }[],
): string | null {
  const byId = new Map(items.map((i) => [i.id, i]));
  const answered = new Set(rows.map((r) => r.itemId));
  if (rows.some((r) => !byId.has(r.itemId))) return "Una actividad ya no está en la lista.";
  const changed = rows.find((r) => byId.get(r.itemId)!.name !== r.name || byId.get(r.itemId)!.frequency !== r.frequency);
  if (changed) return `Vuelve a confirmar: ${byId.get(changed.itemId)!.name}.`;
  const missing = items.find((i) => i.frequency === "DIARIO" && !answered.has(i.id));
  if (missing) return `Falta responder: ${missing.name}.`;
  // Lo no diario que no se hizo no se registra: sigue pendiente.
  const notDaily = rows.find((r) => !r.done && byId.get(r.itemId)!.frequency !== "DIARIO");
  if (notDaily) return `${byId.get(notDaily.itemId)!.name} no es diaria: solo se registra si se hizo.`;
  return null;
}

export const cleaningItemSchema = z
  .object({
    department: z.enum(DEPARTMENT_KEYS as [DepartmentKey, ...DepartmentKey[]], "Elige el departamento"),
    areaKey: z.string().min(1).max(60),
    name: z.string().transform(cleanText).pipe(z.string().min(2, "Escribe qué se limpia").max(100, "Máximo 100 caracteres")),
    frequency: z.enum(FREQUENCY_KEYS as [FrequencyKey, ...FrequencyKey[]], "Elige cada cuánto se limpia"),
  })
  .refine((d) => !!findArea(d.department, d.areaKey), { path: ["areaKey"], message: "Área desconocida" });
export type CleaningItemInput = z.input<typeof cleaningItemSchema>;

/* ───────────────────────── Filtros del listado ───────────────────────── */

export const CLEANING_STATUS = { all: "Todos", issues: "Sin realizar", void: "Anulados" } as const;
export type CleaningStatusKey = keyof typeof CLEANING_STATUS;

export type CleaningFilters = {
  view: "list" | "month";
  /** "" = todos (en la vista Mes se usa el primero). */
  department: DepartmentKey | "";
  month: string;
  from: string;
  to: string;
  status: CleaningStatusKey;
};
export const EMPTY_CLEANING_FILTERS: CleaningFilters = { view: "list", department: "", month: "", from: "", to: "", status: "all" };

/** Lee los filtros de la URL; lo que no es válido se ignora. */
export function parseCleaningFilters(sp: Record<string, string | string[] | undefined>): CleaningFilters {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const today = todayISO();
  const day = (k: string) => (isRealISO(get(k)) && get(k) <= today ? get(k) : "");
  let from = day("from");
  let to = day("to");
  if (from && to && from > to) [from, to] = [to, from];
  const department = get("department");
  const status = get("status");
  return {
    view: get("view") === "month" ? "month" : "list",
    department: isDepartment(department) ? department : "",
    month: isMonth(get("month")) && get("month") <= monthOf(today) ? get("month") : "",
    from,
    to,
    status: Object.hasOwn(CLEANING_STATUS, status) ? (status as CleaningStatusKey) : "all",
  };
}

export function cleaningFiltersToSearch(f: CleaningFilters) {
  const sp = new URLSearchParams();
  for (const k of Object.keys(EMPTY_CLEANING_FILTERS) as (keyof CleaningFilters)[]) if (f[k] && f[k] !== EMPTY_CLEANING_FILTERS[k]) sp.set(k, f[k]);
  return sp.toString();
}
