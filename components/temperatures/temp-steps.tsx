"use client";

import { CircleCheckBig, FileText, Info, PowerOff, Snowflake, TriangleAlert } from "lucide-react";
import { formatISODate } from "@/lib/entries";
import {
  CORRECTIVE_ACTIONS,
  COLD_UNITS,
  formatTemp,
  initials,
  inRange,
  limitsOf,
  parseTempText,
  rangeLabel,
  SLOTS,
  TEMP_MAX,
  TEMP_MIN,
  type ColdUnit,
  type Slot,
} from "@/lib/temperatures";
import { cn } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { ButtonLink } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Textarea } from "@/components/ui/field";
import { NumericKeypad } from "@/components/ui/numeric-keypad";
import { SegmentedControl } from "@/components/ui/segmented";

export type Note = { observation: string; correctiveAction: string };
export type LastReading = { temp: number | null; date: string; slot: Slot };

/** Estado de un equipo según lo capturado. */
/** invalid = fuera de la escala del termómetro (error de dedo): no cuenta como capturado. */
export type UnitState = "pending" | "ok" | "bad" | "oos" | "invalid";

export function unitState(u: ColdUnit, text: string | undefined, oos: boolean): UnitState {
  if (oos) return "oos";
  const t = parseTempText(text ?? "");
  if (t === null) return "pending";
  if (t < TEMP_MIN || t > TEMP_MAX) return "invalid";
  return inRange(limitsOf(u), t) ? "ok" : "bad";
}

/** Texto del campo → "−4.5" para mostrar (signo menos tipográfico). */
const show = (text: string) => text.replace("-", "−");

// ───────────────────────── Paso 1: lecturas ─────────────────────────

export function ReadingsStep({
  date,
  today,
  minDate,
  onDate,
  slot,
  onSlot,
  takenSlots,
  takenHref,
  recorder,
  values,
  oos,
  active,
  fresh,
  onSelect,
  onKey,
  onBackspace,
  onNext,
  onToggleOos,
  last,
  allDone,
}: {
  date: string;
  today: string;
  minDate: string;
  onDate: (iso: string) => void;
  slot: Slot;
  onSlot: (s: Slot) => void;
  /** Rondas que ya existen para la fecha elegida. */
  takenSlots: Partial<Record<Slot, string>>;
  /** Si la ronda elegida ya existe: enlace a ella (en lugar de capturarla otra vez). */
  takenHref: string | null;
  recorder: string;
  values: Record<string, string>;
  oos: Record<string, boolean>;
  active: number;
  /** El primer número reemplaza lo que había (como una calculadora). */
  fresh: boolean;
  onSelect: (i: number) => void;
  onKey: (k: string) => void;
  onBackspace: () => void;
  onNext: () => void;
  onToggleOos: () => void;
  last: Record<string, LastReading>;
  allDone: boolean;
}) {
  const unit = COLD_UNITS[active];
  const text = values[unit.key] ?? "";
  const state = unitState(unit, text, !!oos[unit.key]);
  const prev = last[unit.key];
  const remaining = COLD_UNITS.filter((u) => ["pending", "invalid"].includes(unitState(u, values[u.key], !!oos[u.key]))).length;

  return (
    // En horizontal: datos y equipos a la izquierda, teclado a la derecha desde arriba (todo cabe sin desplazar).
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="grid min-w-0 gap-4">
        {/* Cuándo y quién. */}
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <span className={ui.label}>Fecha</span>
            <DatePicker compact label="Fecha de la ronda" value={date} min={minDate} max={today} today={today} onChange={onDate} bottomInset={88} />
          </div>
          <div>
            <span className={ui.label}>Ronda</span>
            <SegmentedControl
              aria-label="Ronda"
              size="lg"
              value={String(slot) as "6" | "12"}
              onChange={(v) => onSlot(Number(v) as Slot)}
              options={(Object.keys(SLOTS) as ("6" | "12")[]).map((s) => ({
                value: s,
                label: (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    {SLOTS[Number(s) as Slot]}
                    {takenSlots[Number(s) as Slot] && <CircleCheckBig className="size-4! text-brand-600" aria-label="ya registrada" />}
                  </span>
                ),
              }))}
            />
          </div>
          {takenHref ? (
            // Ocupa el lugar de «Registra»: el teclado no se mueve.
            <div className="flex min-h-[4.75rem] flex-wrap items-center gap-3 rounded-2xl bg-sky-50 px-4 py-2 text-sky-900 ring-1 ring-sky-200 sm:col-span-full">
              <Info className="size-5 shrink-0" />
              <p className="min-w-[min(100%,12rem)] flex-1 text-[15px]">
                La ronda de las {SLOTS[slot]} de este día ya está registrada. Elige otra ronda u otra fecha.
              </p>
              <ButtonLink href={takenHref} variant="secondary">
                <FileText /> Ver ronda
              </ButtonLink>
            </div>
          ) : (
            <div className="min-w-0 sm:col-span-full">
              <span className={ui.label}>Registra</span>
              <div className={cn(ui.group, "flex h-12 items-center gap-3 px-3 text-[17px] font-semibold")}>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">
                  {initials(recorder)}
                </span>
                <span className="truncate">{recorder}</span>
              </div>
            </div>
          )}
        </div>

        {/* Los 8 equipos: toca uno para capturarlo. Gris = falta, verde = en rango, rojo = fuera de rango. */}
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" aria-label="Equipos">
          {COLD_UNITS.map((u, i) => {
            const st = unitState(u, values[u.key], !!oos[u.key]);
            const on = i === active;
            const v = values[u.key] ?? "";
            return (
              <li key={u.key}>
                <button
                  type="button"
                  onClick={() => onSelect(i)}
                  aria-current={on ? "true" : undefined}
                  aria-label={`${u.name}, ${u.location}: ${st === "pending" ? "sin capturar" : st === "oos" ? "fuera de servicio" : `${show(v)} grados${st === "bad" ? ", fuera de rango" : st === "invalid" ? ", fuera de escala" : ""}`}`}
                  className={cn(
                    "pressable relative flex min-h-[5.5rem] w-full flex-col items-start justify-between gap-1 rounded-2xl px-3 py-2.5 text-left transition-[background-color,box-shadow]",
                    st === "ok" && "bg-brand-50 ring-1 ring-brand-200 ring-inset",
                    (st === "bad" || st === "invalid") && "bg-red-50 ring-1 ring-red-300 ring-inset",
                    st === "oos" && "bg-amber-50 ring-1 ring-amber-200 ring-inset",
                    st === "pending" && ui.raised,
                    on && "ring-2 ring-ink ring-offset-2 ring-offset-canvas",
                  )}
                >
                  <span className="flex w-full items-center gap-1.5">
                    {u.kind === "congelador" && <Snowflake className="size-4 shrink-0 text-sky-600" />}
                    <span className="truncate text-[15px] font-semibold">{u.name}</span>
                  </span>
                  <span className="flex w-full items-center gap-1.5">
                    <span
                      className={cn(
                        "text-[1.625rem] leading-none font-bold tabular-nums",
                        st === "pending" && !v && "text-ink-3/60",
                        (st === "bad" || st === "invalid") && "text-red-700",
                        st === "oos" && "text-[15px] leading-tight font-semibold text-amber-800",
                      )}
                    >
                      {st === "oos" ? "Fuera de servicio" : v ? `${show(v)}°` : "—"}
                    </span>
                    {st === "ok" && <CircleCheckBig className="ml-auto size-5 shrink-0 text-brand-600" />}
                    {st === "bad" && <TriangleAlert className="ml-auto size-5 shrink-0 text-red-600" />}
                  </span>
                  <span className="text-[13px] text-ink-3">{u.location}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Equipo activo + teclado. */}
      <div className="grid gap-3 rounded-2xl bg-ink/[0.035] p-3 ring-1 ring-ink/[0.06] sm:p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium text-ink-3 tabular-nums">
              {active + 1} de {COLD_UNITS.length} · {unit.location}
            </div>
            <div className="truncate text-xl font-semibold">{unit.name}</div>
            {/* Altura fija: el teclado nunca se mueve entre toques ni al cambiar de equipo. */}
            <div className="truncate text-[13px] text-ink-2">Rango: {rangeLabel(limitsOf(unit))}</div>
            <div className="truncate text-[13px] text-ink-3">
              {prev
                ? `Última: ${prev.temp === null ? "sin lectura" : formatTemp(prev.temp)} (${formatISODate(prev.date, { day: "numeric", month: "short" })} ${SLOTS[prev.slot]})`
                : "Sin lecturas anteriores"}
            </div>
          </div>
          <button
            type="button"
            aria-pressed={!!oos[unit.key]}
            onClick={onToggleOos}
            className={cn(
              "pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold",
              oos[unit.key] ? "bg-amber-500 text-white" : "bg-surface text-ink-2 ring-1 ring-line ring-inset",
            )}
          >
            <PowerOff className="size-4" /> Fuera de servicio
          </button>
        </div>

        <div
          className={cn(
            "flex h-16 items-center justify-end rounded-xl bg-surface px-4 ring-2 ring-inset",
            state === "bad" || state === "invalid" ? "ring-red-400" : state === "ok" ? "ring-brand-500" : "ring-ink/15",
          )}
          aria-live="polite"
        >
          {oos[unit.key] ? (
            <span className="mr-auto text-[17px] font-medium text-amber-800">Sin lectura: fuera de servicio</span>
          ) : (
            <>
              {state === "invalid" && (
                <span className="mr-auto flex items-center gap-1.5 text-[15px] leading-tight font-semibold text-red-700">
                  <TriangleAlert className="size-5 shrink-0" /> Revisa: de {TEMP_MIN} a {TEMP_MAX} °C
                </span>
              )}
              {state === "bad" && (
                <span className="mr-auto flex items-center gap-1.5 text-[15px] leading-tight font-semibold text-red-700">
                  <TriangleAlert className="size-5 shrink-0" /> Fuera de rango
                </span>
              )}
              <span
                className={cn(
                  "text-[2.25rem] font-bold tabular-nums",
                  !text && "text-ink-3/50",
                  fresh && text && "text-ink-2",
                  (state === "bad" || state === "invalid") && "text-red-700",
                )}
              >
                {text ? show(text) : unit.kind === "congelador" ? "−0" : "0"}
              </span>
              <span className="ml-1 text-2xl font-semibold text-ink-3">°C</span>
            </>
          )}
        </div>

        <NumericKeypad
          allowNegative
          onKey={onKey}
          onBackspace={onBackspace}
          onNext={onNext}
          nextLabel={<span className="text-[15px]">{allDone ? "Listo" : "Siguiente"}</span>}
        />
        {/* En vertical la barra de abajo ya dice cuántos faltan. */}
        <p className="hidden items-start gap-2 text-[13px] text-ink-3 lg:flex">
          <Info className="mt-0.5 size-4 shrink-0" />
          {remaining === 0
            ? "Ya están los 8 equipos. Toca «Listo» o «Siguiente» abajo."
            : unit.kind === "congelador"
              ? "El congelador empieza en negativo; ± cambia el signo."
              : `Faltan ${remaining} ${remaining === 1 ? "equipo" : "equipos"}. «Siguiente» salta al que falta.`}
        </p>
      </div>
    </div>
  );
}

// ───────────────────────── Paso 2: desviaciones ─────────────────────────

export function DeviationCard({
  unit,
  text,
  outOfService,
  note,
  onObservation,
  onAction,
}: {
  unit: ColdUnit;
  text: string;
  outOfService: boolean;
  note: Note;
  onObservation: (v: string) => void;
  onAction: (v: string) => void;
}) {
  return (
    <div className={cn("grid gap-3 rounded-2xl p-4 ring-1 sm:p-5", outOfService ? "bg-amber-50 ring-amber-200" : "bg-red-50 ring-red-200")}>
      <p className={cn("flex items-start gap-2.5 font-medium", outOfService ? "text-amber-900" : "text-red-800")}>
        {outOfService ? <PowerOff className="mt-0.5 size-5 shrink-0" /> : <TriangleAlert className="mt-0.5 size-5 shrink-0" />}
        <span>
          <strong>{unit.name}</strong> ({unit.location}):{" "}
          {outOfService ? "fuera de servicio, sin lectura." : `${show(text)} °C — rango ${rangeLabel(limitsOf(unit))}.`}
        </span>
      </p>
      <label className="grid gap-1.5">
        <span className="text-[15px] font-medium text-ink">¿Qué pasó? (obligatorio)</span>
        <Textarea
          value={note.observation}
          onChange={(e) => onObservation(e.target.value)}
          maxLength={500}
          placeholder={outOfService ? "Ej. en descongelamiento, en reparación…" : "Ej. puerta abierta durante la carga, termostato desajustado…"}
          className="min-h-20"
        />
      </label>
      <div className="grid gap-1.5">
        <span className="text-[15px] font-medium text-ink">Acción correctiva (obligatorio)</span>
        <div className="flex flex-wrap gap-2">
          {CORRECTIVE_ACTIONS.map((a) => {
            const on = note.correctiveAction === a;
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() => onAction(on ? "" : a)}
                className={cn(
                  "pressable min-h-11 rounded-full px-3.5 text-[15px] font-medium",
                  on ? "bg-ink text-white" : "bg-surface text-ink ring-1 ring-line ring-inset hover:bg-canvas",
                )}
              >
                {a}
              </button>
            );
          })}
        </div>
        <Input
          value={note.correctiveAction}
          onChange={(e) => onAction(e.target.value)}
          maxLength={500}
          placeholder="O escribe la acción tomada"
          aria-label={`Acción correctiva de ${unit.name}`}
        />
      </div>
    </div>
  );
}

/** ¿Falta algo en la explicación de esta desviación? */
export function noteBlocker(n: Note | undefined): string | null {
  if (!n?.observation.trim()) return "Describe qué pasó";
  if (!n.correctiveAction.trim()) return "Escribe la acción correctiva";
  return null;
}
