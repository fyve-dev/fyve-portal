"use client";

import { Check, CircleCheckBig, History, Info, TriangleAlert, UserPlus, Users, UserX } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { formatISODate } from "@/lib/entries";
import { CORRECTIVE_ACTIONS, CRITERIA, CRITERIA_KEYS, initials, UNIFORM_NOTE, type CriterionKey } from "@/lib/hygiene";
import { cn, normalize } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { Button } from "@/components/ui/button";
import { CheckRow } from "@/components/ui/check-row";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Textarea } from "@/components/ui/field";
import { SearchBar } from "@/components/ui/search-bar";

export type WizardWorker = { id: string; name: string };
export type Answer = {
  checks: Record<CriterionKey, boolean | null>;
  observation: string;
  correctiveAction: string;
};
/** Observaciones recientes de un trabajador (para avisar de reincidencias). */
export type RecentIssue = { date: string; criteria: CriterionKey[] };

// ───────────────────────── Paso 1: día y asistencia ─────────────────────────

export function AttendanceStep({
  date,
  today,
  minDate,
  onDate,
  reviewer,
  workers,
  present,
  onToggle,
  onAll,
  onNone,
  onAdd,
}: {
  date: string;
  today: string;
  minDate: string;
  onDate: (iso: string) => void;
  reviewer: string;
  workers: WizardWorker[];
  present: Set<string>;
  onToggle: (id: string) => void;
  onAll: () => void;
  onNone: () => void;
  onAdd: () => void;
}) {
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const shown = useMemo(() => {
    const nq = normalize(q.trim());
    return nq ? workers.filter((w) => normalize(w.name).includes(nq)) : workers;
  }, [workers, q]);

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className={ui.label}>Fecha de la revisión</span>
          <DatePicker label="Fecha de la revisión" value={date} min={minDate} max={today} today={today} onChange={onDate} bottomInset={88} />
        </div>
        <div>
          <span className={ui.label}>Revisa</span>
          <div className={cn(ui.group, "flex h-14 items-center gap-3 px-4 text-[17px] font-semibold")}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">{initials(reviewer)}</span>
            <span className="truncate">{reviewer}</span>
          </div>
        </div>
      </div>

      <section>
        <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
          <h2 className="flex-1 text-[15px] font-semibold text-ink-2">
            ¿Quiénes vinieron {date === today ? "hoy" : "ese día"}?{" "}
            <span className="font-normal text-ink-3 tabular-nums">
              {present.size} de {workers.length} presentes
            </span>
          </h2>
          {workers.length > 0 && (
            <>
              <Button variant="ghost" onClick={onAll}>
                <Users /> Todos
              </Button>
              <Button variant="ghost" onClick={onNone}>
                <UserX /> Ninguno
              </Button>
            </>
          )}
        </div>
        {workers.length > 12 && (
          <SearchBar value={query} onChange={setQuery} placeholder="Buscar trabajador" aria-label="Buscar trabajador" className="mb-3" autoCapitalize="words" />
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-2.5">
          {shown.map((w) => {
            const on = present.has(w.id);
            return (
              <li key={w.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => onToggle(w.id)}
                  className={cn(
                    "pressable flex min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-[background-color,box-shadow]",
                    on ? ui.selected : cn(ui.raised, "text-ink-3"),
                  )}
                >
                  <span
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-full text-[14px] font-bold",
                      on ? "bg-brand-500 text-white" : "bg-ink/[0.06] text-ink-3",
                    )}
                  >
                    {on ? <Check className="size-5" strokeWidth={3} /> : initials(w.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("line-clamp-2 block text-[16px] leading-tight font-semibold", on ? "text-ink" : "text-ink-2")}>{w.name}</span>
                    <span className="block text-[13px] text-ink-3">{on ? "Presente" : "No vino"}</span>
                  </span>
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
      </section>
    </div>
  );
}

// ───────────────────────── Paso 2: revisión de un trabajador ─────────────────────────

export function ReviewStep({
  strip,
  worker,
  index,
  total,
  answer,
  issues,
  onAnswer,
  onAllOk,
  onObservation,
  onAction,
}: {
  /** Fichas de todos los presentes: arriba en vertical, a la izquierda en horizontal. */
  strip: ReactNode;
  worker: WizardWorker;
  index: number;
  total: number;
  answer: Answer;
  issues: RecentIssue[];
  onAnswer: (k: CriterionKey, ok: boolean) => void;
  onAllOk: () => void;
  onObservation: (v: string) => void;
  onAction: (v: string) => void;
}) {
  const failed = CRITERIA_KEYS.filter((k) => answer.checks[k] === false);
  const allOk = CRITERIA_KEYS.every((k) => answer.checks[k] === true);
  // Reincidencia: misma falla en los últimos días (o cualquier observación reciente, en tono más suave).
  const repeated = issues.filter((i) => i.criteria.some((k) => failed.includes(k)));

  // Al marcar el primer "No", el panel de observación entra a la vista (en vertical queda abajo).
  const panelRef = useRef<HTMLDivElement>(null);
  const hasFailed = failed.length > 0;
  const wasFailed = useRef(hasFailed);
  useEffect(() => {
    if (hasFailed && !wasFailed.current) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panelRef.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    }
    wasFailed.current = hasFailed;
  }, [hasFailed]);

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:items-start lg:gap-4">
      <div className="grid gap-3 lg:gap-4">
        <div className="min-w-0 lg:order-last">{strip}</div>
        {/* Nombre y "Cumple todo" en una fila cuando cabe: deja la lista de rubros a la vista sin desplazar. */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-50 text-lg font-bold text-brand-700 ring-1 ring-brand-200">
            {initials(worker.name)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-ink-3 tabular-nums">
              Trabajador {index + 1} de {total}
            </div>
            <h2 className="truncate text-[1.5rem] leading-tight">{worker.name}</h2>
          </div>
          {/* Lo más común: todo bien en un toque, y pasa al siguiente. */}
          <button
            type="button"
            onClick={onAllOk}
            className={cn(
              "pressable flex h-14 w-full items-center sm:w-auto sm:px-7 lg:w-full justify-center gap-3 rounded-2xl text-xl font-semibold shadow-[0_6px_16px_-8px_var(--color-brand-600)]",
              allOk ? "bg-brand-600 text-white ring-4 ring-brand-100" : "bg-brand-500 text-white hover:bg-brand-600 active:bg-brand-700",
            )}
          >
            <CircleCheckBig className="size-7" /> Cumple todo
          </button>
        </div>
        {issues.length > 0 && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-[15px] text-amber-900 ring-1 ring-amber-200">
            <History className="mt-0.5 size-5 shrink-0" />
            <p>
              Observaciones recientes:{" "}
              {issues
                .slice(0, 3)
                .map((i) => `${i.criteria.map((k) => CRITERIA[k].short.toLowerCase()).join(", ")} (${formatISODate(i.date, { day: "numeric", month: "short" })})`)
                .join(" · ")}
            </p>
          </div>
        )}
        <p className="hidden items-start gap-2 px-1 text-[13px] text-ink-3 lg:flex">
          <Info className="mt-0.5 size-4 shrink-0" /> {UNIFORM_NOTE}
        </p>
      </div>

      <div className="grid gap-4">
        {/* En horizontal las filas bajan a 52 px (los botones Sí/No siguen en 44) para que los 7 rubros quepan sin desplazar. */}
        <div className={cn(ui.group, "divide-y divide-line lg:[&>div]:min-h-13")}>
          {CRITERIA_KEYS.map((k) => (
            <CheckRow key={k} label={CRITERIA[k].label} value={answer.checks[k]} onAnswer={(ok) => onAnswer(k, ok)} />
          ))}
        </div>

        {failed.length > 0 && (
          <div ref={panelRef} className="grid scroll-mb-28 gap-3 rounded-2xl bg-red-50 p-4 ring-1 ring-red-200 sm:p-5">
            <p className="flex items-start gap-2.5 font-medium text-red-800">
              <TriangleAlert className="mt-0.5 size-5 shrink-0" />
              No cumple: {failed.map((k) => CRITERIA[k].label.toLowerCase()).join(", ")}.
            </p>
            {repeated.length > 0 && (
              <p className="rounded-xl bg-red-100 px-3 py-2 text-[15px] font-medium text-red-900">
                Reincidencia: ya tuvo esta falla el {repeated.map((i) => formatISODate(i.date, { day: "numeric", month: "short" })).join(", ")}.
                Considera notificar para acta administrativa.
              </p>
            )}
            <label className="grid gap-1.5">
              <span className="text-[15px] font-medium text-red-900">¿Qué se encontró? (obligatorio)</span>
              <Textarea
                value={answer.observation}
                onChange={(e) => onObservation(e.target.value)}
                maxLength={500}
                placeholder="Ej. traía anillo, uñas largas, sin cofia…"
                className="min-h-20"
              />
            </label>
            <div className="grid gap-1.5">
              <span className="text-[15px] font-medium text-red-900">Acción correctiva / preventiva (obligatorio)</span>
              <div className="flex flex-wrap gap-2">
                {CORRECTIVE_ACTIONS.map((a) => {
                  const on = answer.correctiveAction === a;
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={on}
                      onClick={() => onAction(on ? "" : a)}
                      className={cn(
                        "pressable min-h-11 rounded-full px-3.5 text-[15px] font-medium",
                        on ? "bg-red-600 text-white" : "bg-surface text-red-900 ring-1 ring-red-200 ring-inset hover:bg-red-100",
                      )}
                    >
                      {a}
                    </button>
                  );
                })}
              </div>
              <Input
                value={answer.correctiveAction}
                onChange={(e) => onAction(e.target.value)}
                maxLength={500}
                placeholder="O escribe la acción tomada"
                aria-label="Acción correctiva o preventiva"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** ¿Está completa la revisión de este trabajador? Devuelve el motivo si no. */
export function answerBlocker(a: Answer | undefined): string | null {
  if (!a || CRITERIA_KEYS.some((k) => a.checks[k] == null)) return "Responde cada punto o toca «Cumple todo»";
  if (CRITERIA_KEYS.some((k) => a.checks[k] === false)) {
    if (!a.observation.trim()) return "Describe qué se encontró";
    if (!a.correctiveAction.trim()) return "Escribe la acción correctiva";
  }
  return null;
}
