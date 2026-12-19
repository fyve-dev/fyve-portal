"use client";

import { ChevronLeft, ChevronRight, CircleCheckBig, ClipboardList, FileText, History, Info, TriangleAlert, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { formatISODate, isRealISO } from "@/lib/entries";
import { createHygieneCheck, type CreatedHygieneCheck, type WorkerData } from "@/lib/hygiene-actions";
import { CRITERIA, CRITERIA_KEYS, addDays, BACKDATE_DAYS, formatHygieneFolio, HYGIENE_FORMAT, longDate, REINCIDENCE_DAYS, RULES_NOTE, type CriterionKey } from "@/lib/hygiene";
import { cn } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { BackLink, Card } from "@/components/ui/card";
import { HygieneGrid, CriteriaLegend } from "./hygiene-grid";
import { answerBlocker, AttendanceStep, ReviewStep, type Answer, type RecentIssue, type WizardWorker } from "./hygiene-steps";
import { WorkerNameDialog } from "./worker-dialog";

export type HygieneWizardData = {
  moduleId: string;
  moduleSlug: string;
  userId: string;
  userName: string;
  today: string;
  /** Fecha más antigua que se puede capturar. */
  minDate: string;
  workers: WizardWorker[];
  /** Quiénes vinieron en la última revisión (se preseleccionan). */
  lastPresentIds: string[];
  /** workerId → observaciones de los últimos días. */
  recentIssues: Record<string, RecentIssue[]>;
  /** Días recientes que ya tienen revisión vigente → id. */
  takenDates: Record<string, string>;
};

type Draft = {
  step: number;
  date: string;
  present: string[];
  /** Trabajador que se está revisando (índice en `present`). */
  cursor: number;
  answers: Record<string, Answer>;
};

const STEPS = ["Asistencia", "Revisión", "Resumen"] as const;
const DRAFT_TTL = 12 * 60 * 60 * 1000;
const EMPTY_CHECKS = Object.fromEntries(CRITERIA_KEYS.map((k) => [k, null])) as Record<CriterionKey, boolean | null>;
const ALL_OK = Object.fromEntries(CRITERIA_KEYS.map((k) => [k, true])) as Record<CriterionKey, boolean>;
const emptyAnswer = (): Answer => ({ checks: EMPTY_CHECKS, observation: "", correctiveAction: "" });

const noopSubscribe = () => () => {};

function readStoredDraft(key: string): string | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const { savedAt } = JSON.parse(raw) as { savedAt: number };
    return Date.now() - savedAt > DRAFT_TTL ? null : raw;
  } catch {
    return null;
  }
}

export function HygieneWizard({ data }: { data: HygieneWizardData }) {
  const router = useRouter();
  const storageKey = `fyve:fcal02:${data.userId}`;
  // Trabajadores agregados en esta captura (antes de que la página se recargue con ellos).
  const [added, setAdded] = useState<WizardWorker[]>([]);
  const workers = useMemo(() => {
    const ids = new Set(data.workers.map((w) => w.id));
    return [...data.workers, ...added.filter((w) => !ids.has(w.id))].sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [data.workers, added]);

  const emptyDraft = (): Draft => ({
    step: 0,
    date: data.today,
    // Los de la última revisión; la primera vez, todos (casi siempre vienen todos).
    present: data.lastPresentIds.length
      ? data.lastPresentIds.filter((id) => data.workers.some((w) => w.id === id))
      : data.workers.map((w) => w.id),
    cursor: 0,
    answers: {},
  });

  const [d, setD] = useState<Draft>(emptyDraft);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<(CreatedHygieneCheck & { date: string; count: number }) | null>(null);
  const [draftDismissed, setDraftDismissed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addKey, setAddKey] = useState(0);
  // Dirección de la animación: paso o trabajador siguiente / anterior.
  const position = d.step * 1000 + (d.step === 1 ? d.cursor : 0);
  const [prevPos, setPrevPos] = useState(position);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  if (position !== prevPos) {
    setDir(position > prevPos ? "forward" : "back");
    setPrevPos(position);
  }

  // Orden de revisión = orden alfabético de los presentes.
  const present = useMemo(() => workers.filter((w) => d.present.includes(w.id)), [workers, d.present]);
  const presentSet = useMemo(() => new Set(d.present), [d.present]);
  const current = present[d.cursor];

  // Captura a medias en este iPad (sobrevive a una recarga accidental).
  const storedRaw = useSyncExternalStore(noopSubscribe, () => readStoredDraft(storageKey), () => null);
  const stored = useMemo(() => {
    if (!storedRaw) return null;
    try {
      const { draft } = JSON.parse(storedRaw) as { draft: Draft };
      return draft.step === 0 && Object.keys(draft.answers ?? {}).length === 0 ? null : draft;
    } catch {
      return null;
    }
  }, [storedRaw]);
  const offerDraft = !!stored && !touched && !result && !draftDismissed;

  useEffect(() => {
    if (!touched || result) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ savedAt: Date.now(), draft: d }));
    } catch {
      // Sigue funcionando si el dispositivo bloquea el almacenamiento.
    }
  }, [d, touched, result, storageKey]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [position, result]);

  /** Cambios que dependen del estado anterior: dos toques seguidos nunca se pisan. */
  const change = (fn: (prev: Draft) => Partial<Draft>) => {
    setTouched(true);
    setD((prev) => ({ ...prev, ...fn(prev) }));
  };

  const update = (patch: Partial<Draft>) => {
    setTouched(true);
    setD((prev) => ({ ...prev, ...patch }));
  };
  const go = (step: number, cursor = d.cursor) => {
    toast.dismiss();
    update({ step, cursor });
  };

  const setAnswer = (id: string, patch: (prev: Answer) => Partial<Answer>) =>
    change((prev) => {
      const a = prev.answers[id] ?? emptyAnswer();
      return { answers: { ...prev.answers, [id]: { ...a, ...patch(a) } } };
    });

  const takenId = data.takenDates[d.date];
  const firstPending = present.findIndex((w) => answerBlocker(d.answers[w.id]) !== null);
  const failedCount = present.filter((w) => CRITERIA_KEYS.some((k) => d.answers[w.id]?.checks[k] === false)).length;

  const blocker = (step: number): string | null => {
    if (step === 0) {
      if (!isRealISO(d.date)) return "Elige una fecha válida";
      if (d.date > data.today) return "La fecha no puede ser futura";
      if (d.date < data.minDate) return `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días`;
      if (takenId) return "Este día ya tiene revisión";
      if (present.length === 0) return d.date === data.today ? "Marca quién vino hoy" : "Marca quién vino ese día";
      return null;
    }
    if (step === 1) return current ? answerBlocker(d.answers[current.id]) : null;
    return null;
  };

  const next = () => {
    const why = blocker(d.step);
    if (why) return void toast.error(why);
    if (d.step === 0) {
      const start = firstPending === -1 ? 0 : firstPending;
      return go(1, start);
    }
    if (d.step === 1) {
      // Al siguiente pendiente; si ya no hay, al resumen.
      const after = present.findIndex((w, i) => i > d.cursor && answerBlocker(d.answers[w.id]) !== null);
      if (after !== -1) return go(1, after);
      if (firstPending !== -1 && firstPending !== d.cursor) return go(1, firstPending);
      return go(2);
    }
  };

  const back = () => {
    if (d.step === 1 && d.cursor > 0) return go(1, d.cursor - 1);
    if (d.step === 2) return go(1, Math.max(0, present.length - 1));
    go(0);
  };

  const allOk = () => {
    if (!current) return;
    const answers = { ...d.answers, [current.id]: { checks: ALL_OK, observation: "", correctiveAction: "" } };
    const nextPending = present.findIndex((w, i) => i !== d.cursor && answerBlocker(answers[w.id]) !== null);
    toast.dismiss();
    const after = present.findIndex((w, i) => i > d.cursor && answerBlocker(answers[w.id]) !== null);
    update({ answers, ...(after !== -1 ? { cursor: after } : nextPending !== -1 ? { cursor: nextPending } : { step: 2 }) });
  };

  const toggle = (id: string) =>
    change((prev) => ({ present: prev.present.includes(id) ? prev.present.filter((p) => p !== id) : [...prev.present, id] }));

  const submit = async () => {
    for (const s of [0, 1]) {
      const why = s === 0 ? blocker(0) : firstPending !== -1 ? answerBlocker(d.answers[present[firstPending].id]) : null;
      if (why) {
        go(s, s === 1 ? firstPending : d.cursor);
        toast.error(why);
        return;
      }
    }
    setSaving(true);
    try {
      const res = await createHygieneCheck({
        moduleId: data.moduleId,
        date: d.date,
        rows: present.map((w) => {
          const a = d.answers[w.id];
          return {
            workerId: w.id,
            ...(Object.fromEntries(CRITERIA_KEYS.map((k) => [k, a.checks[k] === true])) as Record<CriterionKey, boolean>),
            observation: a.observation,
            correctiveAction: a.correctiveAction,
          };
        }),
      });
      if (!res.ok) {
        if (res.existingId)
          toast.error(res.error, { action: { label: "Ver", onClick: () => router.push(`/m/${data.moduleSlug}/buenas-practicas/${res.existingId}`) } });
        else toast.error(res.error);
        return;
      }
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* Ya se guardó. */
      }
      setResult({ ...res.data, date: d.date, count: present.length });
      router.refresh();
    } catch {
      toast.error("No se pudo conectar para guardar la revisión. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const listHref = `/m/${data.moduleSlug}/buenas-practicas`;

  // ───────────── Pantalla de éxito ─────────────
  if (result) {
    return (
      <div className="appear mx-auto grid max-w-xl gap-6 py-6 text-center">
        <div className={cn("mx-auto grid size-20 place-items-center rounded-full text-white", result.conforming ? "bg-brand-500" : "bg-amber-500")}>
          {result.conforming ? <CircleCheckBig className="size-11" /> : <TriangleAlert className="size-10" />}
        </div>
        <div>
          <h1>{result.conforming ? "Revisión registrada" : "Registrada con observaciones"}</h1>
          <p className="mt-1.5 text-ink-2">
            {longDate(result.date)} · {result.count}{" "}
            {result.count === 1 ? "trabajador" : "trabajadores"}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Folio</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{formatHygieneFolio(result.folio)}</div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Observaciones</div>
            <div className={cn("mt-1 text-xl font-semibold tabular-nums", result.observations > 0 && "text-red-700")}>
              {result.observations === 0 ? "Ninguna" : result.observations}
            </div>
          </Card>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <ButtonLink size="lg" variant="brand" href={`${listHref}/${result.id}`}>
            <FileText /> Ver revisión
          </ButtonLink>
          <ButtonLink size="lg" variant="secondary" href={listHref}>
            <ClipboardList /> Ver registros
          </ButtonLink>
        </div>
      </div>
    );
  }

  const isLast = d.step === STEPS.length - 1;
  const why = isLast ? null : blocker(d.step);
  const status =
    why ??
    (d.step === 1 && current
      ? `${present.filter((w) => answerBlocker(d.answers[w.id]) === null).length} de ${present.length} revisados`
      : `Paso ${d.step + 1} de ${STEPS.length}`);

  return (
    <div className="mx-auto w-full max-w-5xl pb-[calc(3rem+env(safe-area-inset-bottom))]">
      {/* Mientras se guarda no se puede cambiar nada: lo que se tocara ya no iría en el registro. */}
      <header inert={saving} className={cn("mb-3 transition-opacity", saving && "opacity-60")}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BackLink href={listHref} className="mb-0">
            Buenas prácticas
          </BackLink>
          <div className="min-w-0 flex-1 max-sm:basis-full sm:border-l sm:border-line sm:pl-3">
            <div className="text-[13px] font-medium text-ink-3">{HYGIENE_FORMAT} · Chequeo preoperativo</div>
            <h1 className="truncate text-[1.5rem] leading-tight">{d.step === 0 ? "Nueva revisión" : STEPS[d.step]}</h1>
          </div>
          {d.step > 0 && (
            <div className="text-[15px] text-ink-2 max-sm:w-full">
              {formatISODate(d.date, { weekday: "long", day: "numeric", month: "short" })} ·{" "}
              <strong className="text-ink tabular-nums">{present.length}</strong> presentes
            </div>
          )}
        </div>
        <ol className="mt-2 grid grid-cols-3 gap-1.5" aria-label="Pasos">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                disabled={i > d.step}
                onClick={() => go(i, i === 1 ? (firstPending === -1 ? 0 : firstPending) : d.cursor)}
                aria-current={i === d.step ? "step" : undefined}
                aria-label={`Paso ${i + 1}: ${label}`}
                className="flex h-11 w-full flex-col justify-center gap-1 disabled:cursor-default"
              >
                <span className={cn("h-1.5 rounded-full transition-colors", i <= d.step ? "bg-brand-500" : "bg-ink/10")} />
                <span className={cn("truncate text-[13px]", i === d.step ? "font-semibold text-ink" : "text-ink-3")}>{label}</span>
              </button>
            </li>
          ))}
        </ol>
      </header>

      {offerDraft && stored && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:p-5">
          <History className="size-6 shrink-0 text-amber-700" />
          <p className="min-w-[min(100%,14rem)] flex-1 text-amber-900">
            Tienes una revisión sin terminar ({formatISODate(stored.date)}, {Object.keys(stored.answers ?? {}).length} revisados).
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              try {
                sessionStorage.removeItem(storageKey);
              } catch {
                /* Almacenamiento no disponible. */
              }
              setDraftDismissed(true);
            }}
          >
            Descartar
          </Button>
          <Button
            variant="brand"
            onClick={() => {
              // Solo trabajadores que siguen activos; la fecha se revalida en el paso 1.
              const ids = new Set(workers.map((w) => w.id));
              const kept = (stored.present ?? []).filter((id) => ids.has(id));
              const date = isRealISO(stored.date) && stored.date <= data.today && stored.date >= data.minDate ? stored.date : data.today;
              const answers = Object.fromEntries(Object.entries(stored.answers ?? {}).filter(([id]) => ids.has(id)));
              // Retoma en el primer trabajador pendiente (en el orden de revisión).
              const order = workers.filter((w) => kept.includes(w.id));
              const pending = order.findIndex((w) => answerBlocker(answers[w.id]) !== null);
              setTouched(true);
              setD({
                step: kept.length && date === stored.date ? Math.min(Math.max(stored.step, 0), 2) : 0,
                date,
                present: kept,
                cursor: Math.max(pending, 0),
                answers,
              });
              if (kept.length < (stored.present ?? []).length) toast.info("Algunos trabajadores del borrador ya fueron dados de baja.");
            }}
          >
            Continuar
          </Button>
        </div>
      )}

      {d.step === 0 && takenId && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-sky-50 p-4 text-sky-900 ring-1 ring-sky-200 sm:p-5">
          <Info className="size-6 shrink-0" />
          <p className="min-w-[min(100%,14rem)] flex-1">
            El {longDate(d.date).toLowerCase()} ya tiene su revisión. Solo hay una por día.
          </p>
          <ButtonLink href={`${listHref}/${takenId}`} variant="secondary">
            <FileText /> Ver revisión
          </ButtonLink>
        </div>
      )}

      {/* Una llave por paso y por trabajador: cada pantalla entra desde el lado hacia el que se avanza. */}
      <div key={`step-${position}`} inert={saving} className={cn("transition-opacity", dir === "forward" ? "step-forward" : "step-back", saving && "opacity-60")}>
        {d.step === 0 && (
          <AttendanceStep
            date={d.date}
            today={data.today}
            minDate={data.minDate}
            onDate={(date) => update({ date })}
            reviewer={data.userName}
            workers={workers}
            present={presentSet}
            onToggle={toggle}
            onAll={() => update({ present: workers.map((w) => w.id) })}
            onNone={() => update({ present: [] })}
            onAdd={() => {
              setAddKey((k) => k + 1);
              setAdding(true);
            }}
          />
        )}

        {d.step === 1 && current && (
          <div className="grid gap-3">
            <ReviewStep
              strip={
                <>
                {/* Todos los presentes: verde = cumple, rojo = con observación, gris = pendiente. Toca para ir. */}
                <ul className="flex gap-2 overflow-x-auto p-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible" aria-label="Trabajadores">
                  {present.map((w, i) => {
                    const a = d.answers[w.id];
                    const done = answerBlocker(a) === null;
                    const bad = CRITERIA_KEYS.some((k) => a?.checks[k] === false);
                    return (
                      <li key={w.id} className="shrink-0">
                        <button
                          type="button"
                          onClick={() => go(1, i)}
                          aria-current={i === d.cursor ? "true" : undefined}
                          className={cn(
                            "pressable flex h-11 max-w-48 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-medium",
                            i === d.cursor && "ring-2 ring-ink ring-offset-2 ring-offset-canvas",
                            bad ? "bg-red-600 text-white" : done ? "bg-brand-500 text-white" : "bg-ink/[0.07] text-ink-2",
                          )}
                        >
                          <span className="truncate">{shortName(w.name)}</span>
                          {bad ? <TriangleAlert className="size-4 shrink-0" /> : done ? <CircleCheckBig className="size-4 shrink-0" /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                </>
              }
              worker={current}
              index={d.cursor}
              total={present.length}
              answer={d.answers[current.id] ?? emptyAnswer()}
              issues={(data.recentIssues[current.id] ?? []).filter((i) => i.date < d.date && i.date >= addDays(d.date, -REINCIDENCE_DAYS))}
              onAnswer={(k, ok) => setAnswer(current.id, (a) => ({ checks: { ...a.checks, [k]: ok } }))}
              onAllOk={allOk}
              onObservation={(observation) => setAnswer(current.id, () => ({ observation }))}
              onAction={(correctiveAction) => setAnswer(current.id, () => ({ correctiveAction }))}
            />
          </div>
        )}

        {d.step === 2 && (
          <div className="grid gap-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Card className="p-4 sm:p-5">
                <div className="text-[15px] text-ink-3">Presentes</div>
                <div className="mt-1 text-2xl font-bold tabular-nums">{present.length}</div>
              </Card>
              <Card className="p-4 sm:p-5">
                <div className="text-[15px] text-ink-3">Cumplen todo</div>
                <div className="mt-1 text-2xl font-bold text-brand-700 tabular-nums">{present.length - failedCount}</div>
              </Card>
              <Card className="col-span-2 p-4 sm:col-span-1 sm:p-5">
                <div className="text-[15px] text-ink-3">Con observaciones</div>
                <div className={cn("mt-1 text-2xl font-bold tabular-nums", failedCount > 0 && "text-red-700")}>{failedCount}</div>
              </Card>
            </div>
            <HygieneGrid
              rows={present.map((w) => ({ id: w.id, name: w.name, checks: d.answers[w.id]?.checks ?? EMPTY_CHECKS }))}
              onRow={(i) => go(1, i)}
            />
            <CriteriaLegend />
            {failedCount > 0 && (
              <ul className="grid gap-2">
                {present
                  .filter((w) => CRITERIA_KEYS.some((k) => d.answers[w.id]?.checks[k] === false))
                  .map((w) => {
                    const a = d.answers[w.id];
                    return (
                      <li key={w.id} className="rounded-2xl bg-red-50 p-4 text-[15px] text-red-900 ring-1 ring-red-200 sm:p-5">
                        <strong>{w.name}</strong> · {CRITERIA_KEYS.filter((k) => a.checks[k] === false).map((k) => CRITERIA[k].short.toLowerCase()).join(", ")}
                        <div className="mt-1">Observación: {a.observation}</div>
                        <div>Acción: {a.correctiveAction}</div>
                      </li>
                    );
                  })}
              </ul>
            )}
            <p className="flex items-start gap-2 text-[13px] text-ink-3">
              <UserCheck className="mt-0.5 size-4 shrink-0" />
              Revisó: {data.userName}. {RULES_NOTE}
            </p>
          </div>
        )}
      </div>

      <WorkerNameDialog
        key={`add-${addKey}`}
        open={adding}
        onClose={() => setAdding(false)}
        moduleId={data.moduleId}
        onSaved={(w: WorkerData) => {
          setAdding(false);
          setAdded((prev) => [...prev, w]);
          change((prev) => ({ present: prev.present.includes(w.id) ? prev.present : [...prev.present, w.id] }));
          toast.success(`${w.name} agregado`);
          router.refresh();
        }}
      />

      {/* Barra fija de lado a lado (como en iPadOS): Anterior · estado · Siguiente / Guardar */}
      <div className="material chrome fixed inset-x-0 bottom-0 z-30 shadow-[0_-1px_0_rgb(0_0_0/0.07),inset_0_1px_0_rgb(255_255_255/0.7)] motion-reduce:transition-none pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:left-[17rem] lg:transition-[left] lg:duration-200 lg:group-data-[collapsed]/shell:left-[4.75rem]">
        <div className="px-5 py-3 sm:px-8 lg:px-10 xl:px-14">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-2 sm:gap-3">
            <Button size="lg" variant="secondary" onClick={back} disabled={d.step === 0 || saving} className="min-w-14 sm:min-w-36">
              <ChevronLeft /> <span className="hidden sm:inline">Anterior</span>
            </Button>
            <p className="line-clamp-3 min-w-0 flex-1 text-center text-[13px] leading-tight sm:text-[15px]" aria-live="polite">
              <span className={cn("font-medium tabular-nums", why ? "text-ink" : "text-ink-2")}>{status}</span>
            </p>
            {isLast ? (
              <Button size="lg" variant="brand" onClick={submit} loading={saving} className="max-sm:px-4 sm:min-w-44">
                <CircleCheckBig /> Guardar<span className="max-sm:hidden"> revisión</span>
              </Button>
            ) : (
              <Button size="lg" variant="brand" onClick={next} disabled={!!why} className="max-sm:px-4 sm:min-w-36">
                Siguiente <ChevronRight />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** "Ana Martínez Ruiz" → "Ana M." (distingue a dos Anas sin ocupar mucho). */
function shortName(name: string) {
  const [first, second] = name.trim().split(/\s+/);
  return second ? `${first} ${second[0]}.` : first;
}
