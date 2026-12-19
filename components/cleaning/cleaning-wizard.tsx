"use client";

import { ChevronLeft, ChevronRight, CircleCheckBig, ClipboardList, FileText, History, SprayCan, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { createCleaningLog, type CreatedCleaningLog } from "@/lib/cleaning-actions";
import {
  BACKDATE_DAYS,
  CLEANING_SLUG,
  DEPARTMENT_KEYS,
  DEPARTMENTS,
  answerKey,
  findArea,
  formatCleaningFolio,
  groupByArea,
  isDepartment,
  periodStatus,
  type DepartmentKey,
} from "@/lib/cleaning";
import { isRealISO } from "@/lib/entries";
import { longDate } from "@/lib/temperatures";
import { cn } from "@/lib/utils";
import { WorkerNameDialog } from "@/components/hygiene/worker-dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { BackLink, Card } from "@/components/ui/card";
import { DailyStep, DepartmentStep, noteBlocker, NotDoneCard, PeriodicStep, WorkersStep, type Note, type PendingItem, type WizardItem, type WizardWorker } from "./cleaning-steps";

export type CleaningWizardData = {
  moduleId: string;
  moduleSlug: string;
  userId: string;
  userName: string;
  today: string;
  minDate: string;
  /** Departamento elegido desde el listado. */
  department: DepartmentKey | null;
  items: Record<DepartmentKey, WizardItem[]>;
  /** "departamento|fecha" → id del registro vigente (días recientes). */
  taken: Record<string, string>;
  /** Fechas en que se hizo cada actividad no diaria. */
  doneDates: Record<string, string[]>;
  /** Primer registro de cada departamento. */
  since: Record<DepartmentKey, string | null>;
  workers: WizardWorker[];
};

type StepKey = "department" | "daily" | "periodic" | "issues" | "who";
const STEP_LABEL: Record<StepKey, string> = {
  department: "Departamento",
  daily: "Diario",
  periodic: "Semanal y mensual",
  issues: "No realizado",
  who: "Quién limpió",
};

type Draft = {
  step: StepKey;
  date: string;
  department: DepartmentKey | null;
  /** Respuestas y notas van por `answerKey`: si la actividad cambia mientras se llena, hay que volver a confirmarla. Lo diario: sí / no. */
  answers: Record<string, boolean>;
  /** Lo no diario que sí se hizo. */
  extras: Record<string, boolean>;
  notes: Record<string, Note>;
  workers: string[];
  /** Actividad no realizada que se está explicando. */
  issue: number;
};

const DRAFT_TTL = 12 * 60 * 60 * 1000;
const EMPTY_NOTE: Note = { observation: "", correctiveAction: "" };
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

function clearStoredDraft(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Almacenamiento no disponible. */
  }
}

export function CleaningWizard({ data }: { data: CleaningWizardData }) {
  const router = useRouter();
  const storageKey = `fyve:limpieza:${data.userId}`;
  const listHref = `/m/${data.moduleSlug}/${CLEANING_SLUG}`;

  const emptyDraft = (date: string, department: DepartmentKey | null): Draft => {
    const open = department && !data.taken[`${department}|${date}`] ? department : null;
    return { step: open ? "daily" : "department", date, department: open, answers: {}, extras: {}, notes: {}, workers: [], issue: 0 };
  };
  const [d, setD] = useState<Draft>(() => emptyDraft(data.today, data.department));
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<(CreatedCleaningLog & { date: string; department: DepartmentKey }) | null>(null);
  const [draftDismissed, setDraftDismissed] = useState(false);
  /** Tras intentar avanzar con la explicación incompleta, el error sale junto a cada campo. */
  const [showErrors, setShowErrors] = useState(false);
  const [adding, setAdding] = useState<number | null>(null);
  /** Agregados aquí mismo, mientras llegan los datos nuevos del servidor. */
  const [added, setAdded] = useState<WizardWorker[]>([]);

  const workers = useMemo(() => {
    const known = new Set(data.workers.map((w) => w.id));
    return [...data.workers, ...added.filter((w) => !known.has(w.id))];
  }, [data.workers, added]);

  // ───────────── Derivado de la lista vigente ─────────────
  const pendingFor = (department: DepartmentKey, date: string): PendingItem[] =>
    data.items[department]
      .filter((i) => i.frequency !== "DIARIO")
      .map((i) => ({ ...i, status: periodStatus(i, date, data.doneDates[i.id] ?? [], data.since[department]) }))
      .filter((i) => !i.status.doneOn);

  const items = d.department ? data.items[d.department] : [];
  const daily = items.filter((i) => i.frequency === "DIARIO");
  const periodic = d.department ? pendingFor(d.department, d.date) : [];
  const answers: Record<string, boolean> = {};
  for (const i of daily) if (answerKey(i) in d.answers) answers[i.id] = d.answers[answerKey(i)];
  const noteOf = (i: WizardItem): Note | undefined => d.notes[answerKey(i)];
  const keyOf = (id: string) => answerKey(items.find((i) => i.id === id)!);
  const extras = periodic.filter((i) => d.extras[answerKey(i)]);
  // En el orden en que se ven en pantalla.
  const notDone = d.department ? groupByArea(d.department, daily.filter((i) => answers[i.id] === false)).flatMap((g) => g.rows) : [];
  const doneCount = daily.filter((i) => answers[i.id]).length + extras.length;
  const selected = new Set(d.workers.filter((id) => workers.some((w) => w.id === id)));

  const steps: StepKey[] = [
    "department",
    ...(daily.length || !d.department ? (["daily"] as const) : []),
    ...(periodic.length ? (["periodic"] as const) : []),
    ...(notDone.length ? (["issues"] as const) : []),
    "who",
  ];
  // Si el paso desapareció (p. ej. ya no hay nada sin realizar), se queda en el anterior disponible.
  const stepIndex = steps.includes(d.step) ? steps.indexOf(d.step) : d.step === "issues" ? steps.indexOf("who") : Math.min(1, steps.length - 1);
  const step = steps[stepIndex];

  // Dirección de la animación entre pasos.
  const [prevIndex, setPrevIndex] = useState(stepIndex);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  if (stepIndex !== prevIndex) {
    setDir(stepIndex > prevIndex ? "forward" : "back");
    setPrevIndex(stepIndex);
  }

  // ───────────── Borrador (sobrevive a una recarga accidental) ─────────────
  const storedRaw = useSyncExternalStore(
    noopSubscribe,
    () => readStoredDraft(storageKey),
    () => null,
  );
  const stored = useMemo(() => {
    if (!storedRaw) return null;
    try {
      const { draft } = JSON.parse(storedRaw) as { draft: Draft };
      const count = Object.keys(draft.answers ?? {}).length + Object.values(draft.extras ?? {}).filter(Boolean).length;
      const date = isRealISO(draft.date) && draft.date <= data.today && draft.date >= data.minDate ? draft.date : null;
      if (!count || !date || !isDepartment(draft.department) || data.taken[`${draft.department}|${date}`]) return null;
      return { draft, department: draft.department, date };
    } catch {
      return null;
    }
  }, [storedRaw, data.today, data.minDate, data.taken]);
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
  }, [step, d.issue, result]);

  const change = (fn: (prev: Draft) => Partial<Draft>) => {
    setTouched(true);
    setD((prev) => ({ ...prev, ...fn(prev) }));
  };
  const go = (to: StepKey, issue = 0) => {
    toast.dismiss();
    setShowErrors(false);
    change(() => ({ step: to, issue }));
  };

  // ───────────── Qué falta en cada paso ─────────────
  const takenId = d.department ? data.taken[`${d.department}|${d.date}`] : undefined;
  const issueCursor = Math.min(Math.max(d.issue, 0), Math.max(notDone.length - 1, 0));
  const issueItem = notDone[issueCursor];
  const firstBadNote = notDone.findIndex((i) => noteBlocker(noteOf(i)) !== null);
  const unanswered = daily.filter((i) => answers[i.id] === undefined).length;

  const blocker = (s: StepKey): string | null => {
    if (s === "department") {
      if (!isRealISO(d.date) || d.date > data.today) return "Elige una fecha válida";
      if (d.date < data.minDate) return `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días`;
      if (!d.department) return "Elige el departamento";
      if (takenId) return `${DEPARTMENTS[d.department].label} ya está registrado ese día`;
    }
    if (s === "daily" && unanswered) return unanswered === 1 ? "Falta 1 actividad" : `Faltan ${unanswered} actividades`;
    if (s === "issues" && firstBadNote !== -1) return `${notDone[firstBadNote].name}: ${noteBlocker(noteOf(notDone[firstBadNote]))!.toLowerCase()}`;
    if (s === "who") {
      if (doneCount + notDone.length === 0) return "Marca al menos una actividad";
      if (doneCount > 0 && selected.size === 0) return "Elige quién limpió";
    }
    return null;
  };
  /** En «No realizado» solo bloquea la tarjeta que está en pantalla. */
  const screenBlocker = step === "issues" && issueItem ? noteBlocker(noteOf(issueItem)) : blocker(step);

  const isLast = step === "who";
  const next = () => {
    if (screenBlocker) return step === "issues" ? setShowErrors(true) : void toast.error(screenBlocker);
    if (step === "issues") {
      const after = notDone.findIndex((i, n) => n > issueCursor && noteBlocker(noteOf(i)) !== null);
      const pending = after !== -1 ? after : firstBadNote;
      if (pending !== -1) return go("issues", pending);
    }
    const to = steps[stepIndex + 1];
    go(to, to === "issues" ? Math.max(firstBadNote, 0) : 0);
  };
  const back = () => {
    if (step === "issues" && issueCursor > 0) return go("issues", issueCursor - 1);
    const to = steps[Math.max(stepIndex - 1, 0)];
    go(to, to === "issues" ? notDone.length - 1 : 0);
  };

  const submit = async () => {
    for (const s of steps) {
      const why = blocker(s);
      if (!why) continue;
      if (s !== step) go(s, s === "issues" ? firstBadNote : 0);
      return void toast.error(why);
    }
    const department = d.department!;
    setSaving(true);
    try {
      const res = await createCleaningLog({
        moduleId: data.moduleId,
        department,
        date: d.date,
        rows: [
          ...daily.map((i) => ({ itemId: i.id, name: i.name, frequency: i.frequency, done: answers[i.id], ...(answers[i.id] ? EMPTY_NOTE : (noteOf(i) ?? EMPTY_NOTE)) })),
          ...extras.map((i) => ({ itemId: i.id, name: i.name, frequency: i.frequency, done: true, ...EMPTY_NOTE })),
        ],
        workerIds: doneCount > 0 ? [...selected] : [],
      });
      if (!res.ok) {
        const { existingId } = res;
        toast.error(res.error, existingId ? { action: { label: "Ver", onClick: () => router.push(`${listHref}/${existingId}`) } } : undefined);
        // La lista cambió o alguien más ya lo registró: datos nuevos, sin perder lo capturado.
        if (res.stale || existingId) router.refresh();
        return;
      }
      clearStoredDraft(storageKey);
      setResult({ ...res.data, date: d.date, department });
      router.refresh();
    } catch {
      toast.error("No se pudo conectar para guardar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  // ───────────── Pantalla de éxito ─────────────
  if (result) {
    const remaining = DEPARTMENT_KEYS.filter((k) => k !== result.department && !data.taken[`${k}|${result.date}`]);
    const ok = result.notDone === 0;
    return (
      <div className="appear mx-auto grid max-w-xl gap-6 py-6 text-center">
        <div className={cn("mx-auto grid size-20 place-items-center rounded-full text-white", ok ? "bg-brand-500" : "bg-amber-500")}>
          {ok ? <CircleCheckBig className="size-11" /> : <TriangleAlert className="size-10" />}
        </div>
        <div>
          <h1>{ok ? "Limpieza registrada" : "Registrada con pendientes"}</h1>
          <p className="mt-1.5 text-ink-2">
            {DEPARTMENTS[result.department].label} · {longDate(result.date)}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Folio</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{formatCleaningFolio(result.formatCode, result.folio)}</div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Sin realizar</div>
            <div className={cn("mt-1 text-xl font-semibold tabular-nums", !ok && "text-red-700")}>{ok ? "Nada" : result.notDone}</div>
          </Card>
        </div>
        {remaining.length > 0 && (
          <div className="grid gap-3">
            {remaining.map((k) => (
              <Button
                key={k}
                size="lg"
                variant="brand"
                onClick={() => {
                  setD({ ...emptyDraft(result.date, k), step: "daily", department: k });
                  setTouched(false);
                  setDraftDismissed(true);
                  setResult(null);
                }}
              >
                <SprayCan /> Seguir con {DEPARTMENTS[k].label}
              </Button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <ButtonLink size="lg" variant="secondary" href={`${listHref}/${result.id}`} className="max-sm:px-3">
            <FileText /> Ver registro
          </ButtonLink>
          <ButtonLink size="lg" variant="secondary" href={listHref} className="max-sm:px-3">
            <ClipboardList /> Ver todos
          </ButtonLink>
        </div>
      </div>
    );
  }

  const status =
    step === "issues"
      ? (screenBlocker ?? `${issueCursor + 1} de ${notDone.length} sin realizar`)
      : (screenBlocker ??
        (step === "periodic"
          ? extras.length
            ? `${extras.length} ${extras.length === 1 ? "marcada" : "marcadas"}`
            : "Si no se hizo nada, sigue"
          : step === "who"
            ? selected.size
              ? `${selected.size} ${selected.size === 1 ? "persona" : "personas"}`
              : "Listo para guardar"
            : `Paso ${stepIndex + 1} de ${steps.length}`));

  return (
    <div className="mx-auto w-full max-w-5xl pb-[calc(3rem+env(safe-area-inset-bottom))]">
      <header className="mb-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BackLink href={listHref} className="mb-0">
            Limpieza
          </BackLink>
          <div className="min-w-0 flex-1 max-sm:basis-full sm:border-l sm:border-line sm:pl-3">
            <div className="text-[13px] font-medium text-ink-3">{d.department ? DEPARTMENTS[d.department].formatCode : "FCAL-14 / 15 / 16"} · Limpieza y sanitización</div>
            <h1 className="truncate text-[1.5rem] leading-tight">{d.department && step !== "department" ? DEPARTMENTS[d.department].label : "Nuevo checklist"}</h1>
          </div>
          {step !== "department" && <div className="text-[15px] text-ink-2 max-sm:w-full">{longDate(d.date)}</div>}
        </div>
        <ol className="mt-2 flex gap-2" aria-label="Pasos">
          {steps.map((s, i) => (
            <li key={s} className="min-w-0 flex-1">
              <button
                type="button"
                disabled={i > stepIndex}
                onClick={() => go(s)}
                aria-current={i === stepIndex ? "step" : undefined}
                aria-label={`Paso ${i + 1}: ${STEP_LABEL[s]}`}
                className="flex h-11 w-full flex-col justify-center gap-1 disabled:cursor-default"
              >
                <span className={cn("h-1.5 w-full rounded-full transition-colors", i <= stepIndex ? "bg-brand-500" : "bg-ink/10")} />
                <span className={cn("w-full truncate text-center text-[13px] max-sm:hidden", i === stepIndex ? "font-semibold text-ink" : "text-ink-3")}>{STEP_LABEL[s]}</span>
              </button>
            </li>
          ))}
        </ol>
        {/* En teléfono los nombres no caben bajo cada barra: solo el paso actual. */}
        <p className="-mt-2 text-[13px] text-ink-3 sm:hidden">
          Paso {stepIndex + 1} de {steps.length} · <span className="font-semibold text-ink">{STEP_LABEL[step]}</span>
        </p>
      </header>

      {offerDraft && stored && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:p-5">
          <History className="size-6 shrink-0 text-amber-700" />
          <p className="min-w-[min(100%,14rem)] flex-1 text-amber-900">
            Tienes un checklist sin terminar: {DEPARTMENTS[stored.department].label}, {longDate(stored.date).toLowerCase()}.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              clearStoredDraft(storageKey);
              setDraftDismissed(true);
            }}
          >
            Descartar
          </Button>
          <Button
            variant="brand"
            onClick={() => {
              const s = stored.draft;
              setTouched(true);
              setD({
                step: s.step in STEP_LABEL ? s.step : "daily",
                date: stored.date,
                department: stored.department,
                answers: s.answers ?? {},
                extras: s.extras ?? {},
                notes: s.notes ?? {},
                workers: Array.isArray(s.workers) ? s.workers : [],
                issue: Number(s.issue) || 0,
              });
            }}
          >
            Continuar
          </Button>
        </div>
      )}

      <div key={`step-${step}`} className={dir === "forward" ? "step-forward" : "step-back"}>
        {step === "department" && (
          <DepartmentStep
            date={d.date}
            today={data.today}
            minDate={data.minDate}
            onDate={(date) => change(() => ({ date }))}
            selected={d.department}
            info={
              Object.fromEntries(
                DEPARTMENT_KEYS.map((k) => {
                  const id = data.taken[`${k}|${d.date}`];
                  return [k, { takenHref: id ? `${listHref}/${id}` : null, overdue: pendingFor(k, d.date).filter((i) => i.status.overdue).length }];
                }),
              ) as Record<DepartmentKey, { takenHref: string | null; overdue: number }>
            }
            // Un toque elige y avanza.
            onSelect={(department) => {
              toast.dismiss();
              change(() => ({ department, step: "daily" }));
            }}
          />
        )}

        {step === "daily" && d.department && (
          <DailyStep
            department={d.department}
            items={daily}
            answers={answers}
            onAnswer={(id, done) => change((prev) => ({ answers: { ...prev.answers, [keyOf(id)]: done } }))}
            onAll={() => change((prev) => ({ answers: { ...Object.fromEntries(daily.map((i) => [answerKey(i), true])), ...prev.answers } }))}
          />
        )}

        {step === "periodic" && d.department && (
          <PeriodicStep
            department={d.department}
            date={d.date}
            today={data.today}
            items={periodic}
            done={Object.fromEntries(extras.map((i) => [i.id, true]))}
            onToggle={(id) => change((prev) => ({ extras: { ...prev.extras, [keyOf(id)]: !prev.extras[keyOf(id)] } }))}
          />
        )}

        {step === "issues" && d.department && issueItem && (
          <div className="grid gap-3">
            {notDone.length > 1 && (
              // Verde = explicada, gris = falta. Toca para ir.
              <ul className="flex flex-wrap gap-2" aria-label="Actividades sin realizar">
                {notDone.map((i, n) => {
                  const done = noteBlocker(noteOf(i)) === null;
                  return (
                    <li key={i.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => go("issues", n)}
                        aria-current={n === issueCursor ? "true" : undefined}
                        className={cn(
                          "pressable flex h-11 max-w-full items-center gap-1.5 rounded-full px-3.5 text-[15px] font-medium",
                          n === issueCursor && "ring-2 ring-ink ring-offset-2 ring-offset-canvas",
                          done ? "bg-brand-500 text-white" : "bg-ink/[0.07] text-ink-2",
                        )}
                      >
                        <span className="truncate">
                          {i.name}
                          {/* "Pisos / drenaje" existe en las dos cámaras. */}
                          {notDone.some((o) => o.id !== i.id && o.name === i.name) && ` · ${findArea(d.department!, i.areaKey)?.name}`}
                        </span>
                        {done && <CircleCheckBig className="size-4 shrink-0" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <NotDoneCard
              key={issueItem.id}
              item={issueItem}
              areaName={findArea(d.department, issueItem.areaKey)?.name ?? ""}
              note={noteOf(issueItem) ?? EMPTY_NOTE}
              showErrors={showErrors}
              onChange={(patch) => change((prev) => ({ notes: { ...prev.notes, [answerKey(issueItem)]: { ...(prev.notes[answerKey(issueItem)] ?? EMPTY_NOTE), ...patch } } }))}
            />
          </div>
        )}

        {step === "who" && (
          <WorkersStep
            doneCount={doneCount}
            notDoneCount={notDone.length}
            workers={workers}
            selected={selected}
            onToggle={(id) => change((prev) => ({ workers: prev.workers.includes(id) ? prev.workers.filter((w) => w !== id) : [...prev.workers, id] }))}
            onAdd={() => setAdding(Date.now())}
            recorder={data.userName}
          />
        )}
      </div>

      {adding !== null && (
        <WorkerNameDialog
          key={adding}
          open
          onClose={() => setAdding(null)}
          moduleId={data.moduleId}
          onSaved={(w) => {
            setAdded((prev) => [...prev, w]);
            change((prev) => ({ workers: [...prev.workers, w.id] }));
            setAdding(null);
            toast.success(`${w.name}: en la lista`);
          }}
        />
      )}

      {/* Barra fija de lado a lado (como en iPadOS): Anterior · estado · Siguiente / Guardar */}
      <div className="material chrome fixed inset-x-0 bottom-0 z-30 shadow-[0_-1px_0_rgb(0_0_0/0.07),inset_0_1px_0_rgb(255_255_255/0.7)] motion-reduce:transition-none pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:left-[17rem] lg:transition-[left] lg:duration-200 lg:group-data-[collapsed]/shell:left-[4.75rem]">
        <div className="px-5 py-3 sm:px-8 lg:px-10 xl:px-14">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-2 sm:gap-3">
            <Button size="lg" variant="secondary" onClick={back} disabled={stepIndex === 0 || saving} aria-label="Anterior" className="min-w-14 sm:min-w-36">
              <ChevronLeft /> <span className="hidden sm:inline">Anterior</span>
            </Button>
            <p className="line-clamp-3 min-w-0 flex-1 text-center text-[13px] leading-tight sm:text-[15px]" aria-live="polite">
              <span className={cn("font-medium tabular-nums", screenBlocker ? "text-ink" : "text-ink-2")}>{status}</span>
            </p>
            {isLast ? (
              <Button size="lg" variant="brand" onClick={submit} loading={saving} disabled={!!screenBlocker} className="max-sm:px-4 sm:min-w-44">
                <CircleCheckBig /> Guardar
              </Button>
            ) : (
              <Button size="lg" variant="brand" onClick={next} disabled={!!screenBlocker && step !== "issues"} className="max-sm:px-4 sm:min-w-36">
                Siguiente <ChevronRight />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
