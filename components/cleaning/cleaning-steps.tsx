"use client";

import { Check, ChevronRight, CircleCheckBig, History, TriangleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { CORRECTIVE_ACTIONS, DEPARTMENT_KEYS, DEPARTMENTS, dueLabel, FREQUENCIES, groupByArea, type DepartmentKey, type FrequencyKey, type PeriodStatus } from "@/lib/cleaning";
import { initials } from "@/lib/temperatures";
import { cn, normalize } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { Badge } from "@/components/ui/card";
import { CheckRow } from "@/components/ui/check-row";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Textarea } from "@/components/ui/field";
import { SearchBar } from "@/components/ui/search-bar";
import { DepartmentIcon } from "./department-icon";

export type WizardItem = { id: string; areaKey: string; name: string; frequency: FrequencyKey; trackedSince: string };
export type PendingItem = WizardItem & { status: PeriodStatus };
export type WizardWorker = { id: string; name: string };
export type Note = { observation: string; correctiveAction: string };

// ───────────────────────── Paso 1: departamento ─────────────────────────

export function DepartmentStep({
  date,
  today,
  minDate,
  onDate,
  selected,
  info,
  onSelect,
}: {
  date: string;
  today: string;
  minDate: string;
  onDate: (iso: string) => void;
  selected: DepartmentKey | null;
  /** Por departamento: registro que ya existe ese día y cuántas actividades vienen atrasadas. */
  info: Record<DepartmentKey, { takenHref: string | null; overdue: number }>;
  onSelect: (d: DepartmentKey) => void;
}) {
  return (
    <div className="grid gap-5">
      <div className="sm:max-w-sm">
        <span className={ui.label}>Fecha de la limpieza</span>
        <DatePicker label="Fecha de la limpieza" value={date} min={minDate} max={today} today={today} onChange={onDate} bottomInset={88} />
      </div>
      <section>
        <h2 className={ui.label}>¿Qué departamento se limpió?</h2>
        <ul className="grid gap-3 lg:grid-cols-3 lg:gap-4">
          {DEPARTMENT_KEYS.map((key) => {
            const d = DEPARTMENTS[key];
            const { takenHref, overdue } = info[key];
            const body = (
              <>
                <span
                  className={cn(
                    "grid size-16 shrink-0 place-items-center rounded-2xl",
                    takenHref ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-600 ring-1 ring-brand-200/70",
                  )}
                >
                  {takenHref ? <Check className="size-8" strokeWidth={3} /> : <DepartmentIcon department={key} className="size-8" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-ink-3">{d.formatCode}</span>
                  <span className="block text-xl leading-tight font-semibold">{d.label}</span>
                  <span className="block text-[15px] text-ink-2">{d.place}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {takenHref ? <Badge tone="green">Ya registrado · Ver</Badge> : <Badge>Sin registrar</Badge>}
                    {!takenHref && overdue > 0 && (
                      <Badge tone="amber">
                        {overdue} {overdue === 1 ? "atrasada" : "atrasadas"}
                      </Badge>
                    )}
                  </span>
                </span>
                <ChevronRight className="size-6 shrink-0 text-ink-3" />
              </>
            );
            const cls = cn(
              "pressable flex h-full min-h-28 w-full items-center gap-4 rounded-2xl p-4 text-left sm:p-5 lg:min-h-52 lg:flex-col lg:items-start lg:[&>svg]:hidden",
              selected === key && !takenHref ? ui.selected : ui.raised,
            );
            return (
              <li key={key}>
                {takenHref ? (
                  <Link href={takenHref} className={cls}>
                    {body}
                  </Link>
                ) : (
                  <button type="button" onClick={() => onSelect(key)} className={cls}>
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

// ───────────────────────── Paso 2: lo diario ─────────────────────────

export function DailyStep({
  department,
  items,
  answers,
  onAnswer,
  onAll,
}: {
  department: DepartmentKey;
  items: WizardItem[];
  answers: Record<string, boolean>;
  onAnswer: (id: string, done: boolean) => void;
  /** Marca como realizado todo lo que falta por responder (lo marcado «No» se respeta). */
  onAll: () => void;
}) {
  const pending = items.filter((i) => answers[i.id] === undefined).length;
  const complete = pending === 0;
  return (
    <div className="grid gap-4 lg:gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="text-xl">¿Se realizó la limpieza?</h2>
          <p className="text-[15px] text-ink-2">Marca «No» en lo que faltó; lo demás, de un toque.</p>
        </div>
        <button
          type="button"
          onClick={onAll}
          disabled={complete}
          className={cn(
            "pressable flex h-14 w-full items-center justify-center gap-3 rounded-2xl px-7 text-xl font-semibold sm:w-auto",
            complete
              ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200 ring-inset"
              : "bg-brand-500 text-white shadow-[0_6px_16px_-8px_var(--color-brand-600)] hover:bg-brand-600 active:bg-brand-700",
          )}
        >
          <CircleCheckBig className="size-7" />
          {complete ? "Todo respondido" : pending === items.length ? "Todo realizado" : "Lo demás, realizado"}
        </button>
      </div>
      <div className="gap-4 md:columns-2">
        {groupByArea(department, items).map(({ area, rows }) => (
          <section key={area.key} aria-label={area.name} className="mb-4 break-inside-avoid lg:mb-3">
            <h3 className="mb-1.5 px-1 text-[15px] font-semibold text-ink-2">{area.name}</h3>
            {/* En horizontal, filas más juntas (los botones siguen en 44 px) para que quepa sin desplazar. */}
            <div className={cn(ui.group, "divide-y divide-line lg:[&>div]:py-0.5")}>
              {rows.map((i) => (
                <CheckRow key={i.id} label={i.name} value={answers[i.id] ?? null} onAnswer={(ok) => onAnswer(i.id, ok)} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

// ───────────────────────── Paso 3: semanal, quincenal y mensual ─────────────────────────

export function PeriodicStep({
  department,
  date,
  today,
  items,
  done,
  onToggle,
}: {
  department: DepartmentKey;
  date: string;
  today: string;
  items: PendingItem[];
  done: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="grid gap-4">
      <div>
        <h2 className="text-xl">¿También se hizo algo de esto {date === today ? "hoy" : "ese día"}?</h2>
        <p className="text-[15px] text-ink-2">Toca solo lo que se limpió. Lo demás sigue pendiente y no impide guardar.</p>
      </div>
      <div className="gap-4 md:columns-2">
        {groupByArea(department, items).map(({ area, rows }) => (
          <section key={area.key} aria-label={area.name} className="mb-4 break-inside-avoid">
            <h3 className="mb-1.5 px-1 text-[15px] font-semibold text-ink-2">{area.name}</h3>
            <ul className="grid gap-2">
              {rows.map((i) => {
                const on = !!done[i.id];
                const f = FREQUENCIES[i.frequency];
                return (
                  <li key={i.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => onToggle(i.id)}
                      className={cn(
                        "pressable flex min-h-16 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left transition-[background-color,box-shadow]",
                        on ? ui.selected : ui.raised,
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-full transition-colors",
                          on ? "bg-brand-500 text-white" : "bg-surface ring-2 ring-ink/20 ring-inset",
                        )}
                      >
                        {on && <Check className="size-5" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] leading-tight font-medium">{i.name}</span>
                        <span className="mt-0.5 block text-[13px] text-ink-3">
                          {on ? `${f.label} · hecho ${date === today ? "hoy" : "ese día"}` : `${f.label} · ${dueLabel(i.status.due, date)}`}
                        </span>
                        {!on && i.status.overdue && (
                          <span className="mt-0.5 flex items-center gap-1 text-[13px] font-semibold text-amber-700">
                            <History className="size-4 shrink-0" /> Atrasada: no se hizo {f.previous}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

// ───────────────────────── Paso 4: lo que no se realizó ─────────────────────────

export function NotDoneCard({
  item,
  areaName,
  note,
  showErrors,
  onChange,
}: {
  item: WizardItem;
  areaName: string;
  note: Note;
  showErrors: boolean;
  onChange: (patch: Partial<Note>) => void;
}) {
  const { observation: noteError, correctiveAction: actionError } = showErrors ? noteErrors(note) : {};
  return (
    <div className="grid gap-4 rounded-2xl bg-red-50 p-4 ring-1 ring-red-200 sm:p-5">
      <p className="flex items-start gap-2.5 text-[17px] font-medium text-red-800">
        <TriangleAlert className="mt-0.5 size-5 shrink-0" />
        <span>
          <strong>{item.name}</strong> ({areaName}): no se realizó.
        </span>
      </p>
      <label className="grid gap-1.5">
        <span className="text-[15px] font-medium text-ink">¿Qué pasó? (obligatorio)</span>
        <Textarea
          value={note.observation}
          onChange={(e) => onChange({ observation: e.target.value })}
          maxLength={500}
          placeholder="Ej. faltó personal, no había jabón, el área estaba ocupada…"
          className="min-h-20"
          aria-invalid={!!noteError}
          aria-describedby={noteError ? "note-error" : undefined}
        />
        {noteError && <FieldError id="note-error">{noteError}</FieldError>}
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
                onClick={() => onChange({ correctiveAction: on ? "" : a })}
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
          onChange={(e) => onChange({ correctiveAction: e.target.value })}
          maxLength={500}
          placeholder="O escribe la acción tomada"
          aria-label={`Acción correctiva de ${item.name}`}
          aria-invalid={!!actionError}
          aria-describedby={actionError ? "action-error" : undefined}
        />
        {actionError && <FieldError id="action-error">{actionError}</FieldError>}
      </div>
    </div>
  );
}

/** ¿Falta algo en la explicación de esta actividad? */
export function noteBlocker(n: Note | undefined): string | null {
  const e = noteErrors(n);
  return e.observation ?? e.correctiveAction ?? null;
}

function noteErrors(n: Note | undefined): Partial<Note> {
  return {
    ...(n?.observation.trim() ? {} : { observation: "Describe qué pasó" }),
    ...(n?.correctiveAction.trim() ? {} : { correctiveAction: "Escribe la acción correctiva" }),
  };
}

function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <span id={id} role="alert" className="flex items-center gap-1.5 text-[15px] font-medium text-red-700">
      <TriangleAlert className="size-4 shrink-0" /> {children}
    </span>
  );
}

// ───────────────────────── Paso 5: quién limpió ─────────────────────────

export function WorkersStep({
  doneCount,
  notDoneCount,
  workers,
  selected,
  onToggle,
  onAdd,
  recorder,
}: {
  doneCount: number;
  notDoneCount: number;
  workers: WizardWorker[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onAdd: () => void;
  recorder: string;
}) {
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const shown = useMemo(() => {
    const nq = normalize(q.trim());
    return nq ? workers.filter((w) => normalize(w.name).includes(nq)) : workers;
  }, [workers, q]);

  return (
    <div className="grid gap-5">
      <p
        className={cn(
          "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl px-4 py-3 text-[17px] ring-1 sm:px-5",
          notDoneCount ? "bg-red-50 text-red-900 ring-red-200" : "bg-brand-50 text-brand-800 ring-brand-200",
        )}
      >
        {notDoneCount ? <TriangleAlert className="size-5 shrink-0" /> : <CircleCheckBig className="size-5 shrink-0" />}
        <strong className="tabular-nums">
          {doneCount} {doneCount === 1 ? "actividad realizada" : "actividades realizadas"}
        </strong>
        {notDoneCount > 0 && <span className="tabular-nums">· {notDoneCount} sin realizar</span>}
      </p>

      {doneCount === 0 ? (
        <p className="px-1 text-ink-2">No se realizó ninguna actividad, así que no hace falta elegir quién limpió.</p>
      ) : (
        <section>
          <h2 className="mb-0.5 px-1 text-xl">¿Quién limpió?</h2>
          <p className="mb-3 px-1 text-[15px] text-ink-2">Puedes elegir a varios.</p>
          {workers.length > 12 && (
            <SearchBar value={query} onChange={setQuery} placeholder="Buscar trabajador" aria-label="Buscar trabajador" className="mb-3" autoCapitalize="words" />
          )}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-2.5">
            {shown.map((w) => {
              const on = selected.has(w.id);
              return (
                <li key={w.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => onToggle(w.id)}
                    className={cn(
                      "pressable flex h-full min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-[background-color,box-shadow]",
                      on ? ui.selected : ui.raised,
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-full text-[14px] font-bold",
                        on ? "bg-brand-500 text-white" : "bg-ink/[0.06] text-ink-2",
                      )}
                    >
                      {on ? <Check className="size-5" strokeWidth={3} /> : initials(w.name)}
                    </span>
                    <span className="line-clamp-2 min-w-0 flex-1 text-[16px] leading-tight font-semibold">{w.name}</span>
                  </button>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                onClick={onAdd}
                className="pressable flex h-full min-h-16 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-200 px-3 font-semibold text-brand-700 hover:bg-brand-50 active:bg-brand-100"
              >
                <UserPlus className="size-5" /> Agregar trabajador
              </button>
            </li>
          </ul>
          {shown.length === 0 && q.trim() && <p className="mt-3 px-1 text-ink-3">Nadie coincide con “{q.trim()}”.</p>}
        </section>
      )}
      <p className="px-1 text-[13px] text-ink-3">Registra: {recorder}</p>
    </div>
  );
}
