"use client";

import { ChevronLeft, ChevronRight, CircleCheckBig, ClipboardList, FileText, History, TriangleAlert, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { isRealISO } from "@/lib/entries";
import { createTempLog, type CreatedTempLog } from "@/lib/temperatures-actions";
import {
  BACKDATE_DAYS,
  COLD_UNITS,
  formatTempFolio,
  limitsOf,
  longDate,
  parseTempText,
  rangeLabel,
  SLOTS,
  TEMP_FORMAT,
  TEMP_MAX,
  TEMP_MIN,
  TEMP_SLUG,
  type Slot,
} from "@/lib/temperatures";
import { cn } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { BackLink, Card } from "@/components/ui/card";
import { applyKey } from "@/components/ui/numeric-keypad";
import { ReadingsTable } from "./temp-table";
import { DeviationCard, noteBlocker, ReadingsStep, unitState, type LastReading, type Note } from "./temp-steps";

export type TempWizardData = {
  moduleId: string;
  moduleSlug: string;
  userId: string;
  userName: string;
  today: string;
  minDate: string;
  /** Ronda sugerida por la hora actual (y por lo que ya está capturado hoy). */
  suggestedSlot: Slot;
  /** "fecha|ronda" → id de la ronda vigente (días recientes). */
  taken: Record<string, string>;
  /** Última lectura de cada equipo (referencia). */
  last: Record<string, LastReading>;
};

type StepKey = "readings" | "deviations" | "summary";
const STEP_LABEL: Record<StepKey, string> = {
  readings: "Lecturas",
  deviations: "Desviaciones",
  summary: "Resumen",
};

type Draft = {
  step: StepKey;
  date: string;
  slot: Slot;
  active: number;
  values: Record<string, string>;
  oos: Record<string, boolean>;
  notes: Record<string, Note>;
  /** Desviación que se está explicando (índice entre las desviaciones). */
  dev?: number;
};

const DRAFT_TTL = 12 * 60 * 60 * 1000;
const scaleError = `revisa la temperatura (${TEMP_MIN} a ${TEMP_MAX} °C)`;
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

export function TempWizard({ data }: { data: TempWizardData }) {
  const router = useRouter();
  const storageKey = `fyve:fcal05:${data.userId}`;

  const emptyDraft = (): Draft => ({
    step: "readings",
    date: data.today,
    slot: data.suggestedSlot,
    active: 0,
    values: {},
    oos: {},
    notes: {},
  });

  const [d, setD] = useState<Draft>(emptyDraft);
  /** El primer número tras elegir un equipo reemplaza su valor. */
  const [fresh, setFresh] = useState(true);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<(CreatedTempLog & { date: string; slot: Slot }) | null>(null);
  const [draftDismissed, setDraftDismissed] = useState(false);

  const states = COLD_UNITS.map((u) => unitState(u, d.values[u.key], !!d.oos[u.key]));
  const deviationUnits = COLD_UNITS.filter((_, i) => states[i] === "bad" || states[i] === "oos");
  const steps: StepKey[] = deviationUnits.length ? ["readings", "deviations", "summary"] : ["readings", "summary"];
  const stepIndex = Math.max(steps.indexOf(d.step), 0);
  const isDone = (s: (typeof states)[number]) => s !== "pending" && s !== "invalid";
  const allDone = states.every(isDone);

  // Dirección de la animación entre pasos.
  const [prevIndex, setPrevIndex] = useState(stepIndex);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  if (stepIndex !== prevIndex) {
    setDir(stepIndex > prevIndex ? "forward" : "back");
    setPrevIndex(stepIndex);
  }

  // Ronda a medias en este iPad (sobrevive a una recarga accidental).
  const storedRaw = useSyncExternalStore(
    noopSubscribe,
    () => readStoredDraft(storageKey),
    () => null,
  );
  const stored = useMemo(() => {
    if (!storedRaw) return null;
    try {
      const { draft } = JSON.parse(storedRaw) as { draft: Draft };
      const count = Object.keys(draft.values ?? {}).length + Object.values(draft.oos ?? {}).filter(Boolean).length;
      return count === 0 ? null : { draft, count };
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
  }, [d.step, result]);

  const change = (fn: (prev: Draft) => Partial<Draft>) => {
    setTouched(true);
    setD((prev) => ({ ...prev, ...fn(prev) }));
  };
  const go = (step: StepKey) => {
    toast.dismiss();
    change(() => ({ step }));
  };

  const takenId = data.taken[`${d.date}|${d.slot}`];
  const takenSlots = Object.fromEntries(
    ([6, 12] as Slot[]).filter((s) => data.taken[`${d.date}|${s}`]).map((s) => [s, data.taken[`${d.date}|${s}`]]),
  ) as Partial<Record<Slot, string>>;

  const firstPending = states.findIndex((s) => !isDone(s));
  const firstBadNote = deviationUnits.findIndex((u) => noteBlocker(d.notes[u.key]) !== null);
  const devCursor = Math.min(Math.max(d.dev ?? 0, 0), Math.max(deviationUnits.length - 1, 0));
  const devUnit = deviationUnits[devCursor];

  const blocker = (step: StepKey): string | null => {
    if (step === "readings") {
      if (!isRealISO(d.date)) return "Elige una fecha válida";
      if (d.date > data.today) return "La fecha no puede ser futura";
      if (d.date < data.minDate) return `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días`;
      if (takenId) return `La ronda de las ${SLOTS[d.slot]} ya está registrada`;
      if (firstPending !== -1)
        return states[firstPending] === "invalid" ? `${COLD_UNITS[firstPending].name}: ${scaleError}` : `Falta ${COLD_UNITS[firstPending].name}`;
      return null;
    }
    // En desviaciones: la tarjeta que está en pantalla.
    if (step === "deviations" && devUnit) {
      const why = noteBlocker(d.notes[devUnit.key]);
      return why && `${devUnit.name}: ${why.toLowerCase()}`;
    }
    return null;
  };
  /** Para guardar: cualquier desviación sin explicar. */
  const anyDeviationBlocker = () => {
    if (firstBadNote === -1) return null;
    const u = deviationUnits[firstBadNote];
    return `${u.name}: ${noteBlocker(d.notes[u.key])!.toLowerCase()}`;
  };

  const nextStep = () => steps[Math.min(stepIndex + 1, steps.length - 1)];
  const next = () => {
    const why = blocker(d.step);
    if (why) return void toast.error(why);
    if (d.step === "deviations") {
      // Una desviación por pantalla: a la siguiente sin explicar; si ya no hay, al resumen.
      const after = deviationUnits.findIndex((u, i) => i > devCursor && noteBlocker(d.notes[u.key]) !== null);
      const pending = after !== -1 ? after : firstBadNote !== -1 && firstBadNote !== devCursor ? firstBadNote : -1;
      if (pending !== -1) return goDev(pending);
      if (devCursor < deviationUnits.length - 1 && firstBadNote !== -1) return goDev(devCursor + 1);
      return go("summary");
    }
    if (d.step === "readings" && deviationUnits.length) {
      toast.dismiss();
      return change(() => ({ step: "deviations", dev: firstBadNote === -1 ? 0 : firstBadNote }));
    }
    go(nextStep());
  };
  const goDev = (i: number) => {
    toast.dismiss();
    change(() => ({ step: "deviations", dev: i }));
  };
  const back = () => {
    if (d.step === "deviations" && devCursor > 0) return goDev(devCursor - 1);
    if (d.step === "summary" && deviationUnits.length) return goDev(deviationUnits.length - 1);
    go(steps[Math.max(stepIndex - 1, 0)]);
  };

  // ───────────── Teclado ─────────────
  const unit = COLD_UNITS[d.active];
  const select = (i: number) => {
    setFresh(true);
    change(() => ({ active: i }));
  };
  const typeKey = (k: string) => {
    const key = unit.key;
    const wasFresh = fresh;
    setFresh(false);
    change((prev) => {
      if (prev.oos[key]) return {};
      const current = prev.values[key] ?? "";
      let nextText: string;
      if (k === "-") nextText = applyKey(current, "-", 1);
      else if (wasFresh || !current) {
        // Valor nuevo: el congelador empieza en negativo (casi siempre lo es).
        const base = unit.kind === "congelador" ? "-" : "";
        nextText = applyKey(base, k, 1);
      } else nextText = applyKey(current, k, 1);
      // Tope de 2 enteros (−30…30): evita errores de dedo.
      if (/^-?\d{3}/.test(nextText)) return {};
      return { values: { ...prev.values, [key]: nextText } };
    });
  };
  const backspace = () => {
    setFresh(false);
    change((prev) => {
      const current = prev.values[unit.key] ?? "";
      const nextText = current.slice(0, -1);
      const values = { ...prev.values };
      if (nextText === "" || nextText === "-") delete values[unit.key];
      else values[unit.key] = nextText;
      return { values };
    });
  };
  const advance = () => {
    // Al siguiente equipo que falte (después del actual); si no hay, al siguiente paso.
    if (states[d.active] === "invalid") return void toast.error(`${unit.name}: ${scaleError}`);
    const after = states.findIndex((s, i) => i > d.active && !isDone(s));
    const any = after !== -1 ? after : firstPending !== -1 && firstPending !== d.active ? firstPending : -1;
    const currentDone = isDone(states[d.active]);
    if (any !== -1 && (currentDone || any !== d.active)) return select(any);
    if (allDone) return next();
    if (!currentDone) return void toast.error(`Anota la temperatura de ${unit.name}`);
  };
  const toggleOos = () => {
    setFresh(true);
    change((prev) => ({
      oos: { ...prev.oos, [unit.key]: !prev.oos[unit.key] },
    }));
  };

  // Teclado físico (escritorio / teclado del iPad): números, punto, menos, borrar, Enter.
  useEffect(() => {
    if (d.step !== "readings" || result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, [role=dialog]")) return;
      if (/^[0-9.]$/.test(e.key)) typeKey(e.key);
      else if (e.key === "-") typeKey("-");
      else if (e.key === "Backspace") backspace();
      else if (e.key === "Enter") advance();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const setNote = (key: string, patch: Partial<Note>) =>
    change((prev) => ({
      notes: {
        ...prev.notes,
        [key]: { ...(prev.notes[key] ?? EMPTY_NOTE), ...patch },
      },
    }));

  const submit = async () => {
    const readingsWhy = blocker("readings");
    if (readingsWhy) {
      go("readings");
      return void toast.error(readingsWhy);
    }
    const devWhy = anyDeviationBlocker();
    if (devWhy) {
      goDev(firstBadNote);
      return void toast.error(devWhy);
    }
    setSaving(true);
    try {
      const res = await createTempLog({
        moduleId: data.moduleId,
        date: d.date,
        slot: d.slot,
        readings: COLD_UNITS.map((u) => {
          const oos = !!d.oos[u.key];
          const note = d.notes[u.key] ?? EMPTY_NOTE;
          return {
            unitKey: u.key,
            outOfService: oos,
            tempC: oos ? null : parseTempText(d.values[u.key] ?? ""),
            observation: note.observation,
            correctiveAction: note.correctiveAction,
          };
        }),
      });
      if (!res.ok) {
        if (res.existingId)
          toast.error(res.error, {
            action: {
              label: "Ver",
              onClick: () => router.push(`/m/${data.moduleSlug}/${TEMP_SLUG}/${res.existingId}`),
            },
          });
        else toast.error(res.error);
        return;
      }
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* Ya se guardó. */
      }
      setResult({ ...res.data, date: d.date, slot: d.slot });
      router.refresh();
    } catch {
      toast.error("No se pudo conectar para guardar la ronda. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const listHref = `/m/${data.moduleSlug}/${TEMP_SLUG}`;

  // ───────────── Pantalla de éxito ─────────────
  if (result) {
    return (
      <div className="appear mx-auto grid max-w-xl gap-6 py-6 text-center">
        <div className={cn("mx-auto grid size-20 place-items-center rounded-full text-white", result.conforming ? "bg-brand-500" : "bg-amber-500")}>
          {result.conforming ? <CircleCheckBig className="size-11" /> : <TriangleAlert className="size-10" />}
        </div>
        <div>
          <h1>{result.conforming ? "Temperaturas registradas" : "Registradas con desviaciones"}</h1>
          <p className="mt-1.5 text-ink-2">
            {longDate(result.date)} · ronda de las {SLOTS[result.slot]}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Folio</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{formatTempFolio(result.folio)}</div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Desviaciones</div>
            <div className={cn("mt-1 text-xl font-semibold tabular-nums", result.deviations > 0 && "text-red-700")}>
              {result.deviations === 0 ? "Ninguna" : result.deviations}
            </div>
          </Card>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <ButtonLink size="lg" variant="brand" href={`${listHref}/${result.id}`}>
            <FileText /> Ver ronda
          </ButtonLink>
          <ButtonLink size="lg" variant="secondary" href={listHref}>
            <ClipboardList /> Ver registros
          </ButtonLink>
        </div>
      </div>
    );
  }

  const isLast = stepIndex === steps.length - 1;
  const why = isLast ? null : blocker(d.step);
  const doneCount = states.filter(isDone).length;
  const status =
    why && !(d.step === "readings" && !takenId && firstPending !== -1 && states[firstPending] === "pending")
      ? why
      : d.step === "readings"
        ? `${doneCount} de ${COLD_UNITS.length} equipos`
        : d.step === "deviations"
          ? `Desviación ${devCursor + 1} de ${deviationUnits.length}`
          : `Paso ${stepIndex + 1} de ${steps.length}`;

  return (
    <div className="mx-auto w-full max-w-5xl pb-[calc(3rem+env(safe-area-inset-bottom))]">
      {/* Mientras se guarda no se puede cambiar nada: lo que se tocara ya no iría en el registro. */}
      <header inert={saving} className={cn("mb-3 transition-opacity", saving && "opacity-60")}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BackLink href={listHref} className="mb-0">
            Temperaturas
          </BackLink>
          <div className="min-w-0 flex-1 max-sm:basis-full sm:border-l sm:border-line sm:pl-3">
            <div className="text-[13px] font-medium text-ink-3">{TEMP_FORMAT} · Cámaras frías y equipos</div>
            <h1 className="truncate text-[1.5rem] leading-tight">{d.step === "readings" ? "Nueva ronda" : STEP_LABEL[d.step]}</h1>
          </div>
          {d.step !== "readings" && (
            <div className="text-[15px] text-ink-2 max-sm:w-full">
              {longDate(d.date)} · <strong className="text-ink tabular-nums">{SLOTS[d.slot]}</strong>
            </div>
          )}
        </div>
        <ol className={cn("mt-2 grid gap-2", steps.length === 3 ? "grid-cols-3" : "grid-cols-2")} aria-label="Pasos">
          {steps.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                disabled={i > stepIndex}
                onClick={() => go(s)}
                aria-current={i === stepIndex ? "step" : undefined}
                aria-label={`Paso ${i + 1}: ${STEP_LABEL[s]}`}
                className="flex h-11 w-full flex-col justify-center gap-1 disabled:cursor-default"
              >
                <span className={cn("h-1.5 rounded-full transition-colors", i <= stepIndex ? "bg-brand-500" : "bg-ink/10")} />
                <span className={cn("truncate text-[13px]", i === stepIndex ? "font-semibold text-ink" : "text-ink-3")}>{STEP_LABEL[s]}</span>
              </button>
            </li>
          ))}
        </ol>
      </header>

      {offerDraft && stored && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:p-5">
          <History className="size-6 shrink-0 text-amber-700" />
          <p className="min-w-[min(100%,14rem)] flex-1 text-amber-900">
            Tienes una ronda sin terminar ({longDate(stored.draft.date)}, {SLOTS[stored.draft.slot] ?? ""}, {stored.count} de {COLD_UNITS.length}{" "}
            equipos).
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
              const s = stored.draft;
              const keys = new Set(COLD_UNITS.map((u) => u.key));
              const keep = <T,>(o: Record<string, T> | undefined) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => keys.has(k)));
              const date = isRealISO(s.date) && s.date <= data.today && s.date >= data.minDate ? s.date : data.today;
              setTouched(true);
              setFresh(true);
              setD({
                step: "readings",
                date,
                slot: s.slot === 6 || s.slot === 12 ? s.slot : data.suggestedSlot,
                active: Math.min(Math.max(Number(s.active) || 0, 0), COLD_UNITS.length - 1),
                values: keep(s.values),
                oos: keep(s.oos),
                notes: keep(s.notes),
              });
            }}
          >
            Continuar
          </Button>
        </div>
      )}

      <div key={`step-${d.step}`} inert={saving} className={cn("transition-opacity", dir === "forward" ? "step-forward" : "step-back", saving && "opacity-60")}>
        {d.step === "readings" && (
          <ReadingsStep
            date={d.date}
            today={data.today}
            minDate={data.minDate}
            onDate={(date) => change(() => ({ date }))}
            slot={d.slot}
            onSlot={(slot) => change(() => ({ slot }))}
            takenSlots={takenSlots}
            takenHref={takenId ? `${listHref}/${takenId}` : null}
            recorder={data.userName}
            values={d.values}
            oos={d.oos}
            active={d.active}
            fresh={fresh}
            onSelect={select}
            onKey={typeKey}
            onBackspace={backspace}
            onNext={advance}
            onToggleOos={toggleOos}
            last={data.last}
            allDone={allDone}
          />
        )}

        {d.step === "deviations" && devUnit && (
          <div className="grid gap-3">
            {deviationUnits.length > 1 && (
              // Todas las desviaciones: verde = explicada, gris = falta. Toca para ir.
              <ul className="flex flex-wrap gap-2" aria-label="Desviaciones">
                {deviationUnits.map((u, i) => {
                  const done = noteBlocker(d.notes[u.key]) === null;
                  return (
                    <li key={u.key}>
                      <button
                        type="button"
                        onClick={() => goDev(i)}
                        aria-current={i === devCursor ? "true" : undefined}
                        className={cn(
                          "pressable flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-medium",
                          i === devCursor && "ring-2 ring-ink ring-offset-2 ring-offset-canvas",
                          done ? "bg-brand-500 text-white" : "bg-ink/[0.07] text-ink-2",
                        )}
                      >
                        {u.name}
                        {done && <CircleCheckBig className="size-4 shrink-0" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <DeviationCard
              key={devUnit.key}
              unit={devUnit}
              text={d.values[devUnit.key] ?? ""}
              outOfService={!!d.oos[devUnit.key]}
              note={d.notes[devUnit.key] ?? EMPTY_NOTE}
              onObservation={(observation) => setNote(devUnit.key, { observation })}
              onAction={(correctiveAction) => setNote(devUnit.key, { correctiveAction })}
            />
          </div>
        )}

        {d.step === "summary" && (
          <div className="grid gap-4">
            <p
              className={cn(
                "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl px-4 py-3 text-[17px] ring-1 sm:px-5",
                deviationUnits.length ? "bg-red-50 text-red-900 ring-red-200" : "bg-brand-50 text-brand-800 ring-brand-200",
              )}
            >
              {deviationUnits.length ? <TriangleAlert className="size-5 shrink-0" /> : <CircleCheckBig className="size-5 shrink-0" />}
              <strong className="tabular-nums">
                {states.filter((s) => s === "ok").length} de {COLD_UNITS.length} en rango
              </strong>
              {deviationUnits.length > 0 && (
                <span>
                  · {deviationUnits.length} {deviationUnits.length === 1 ? "desviación" : "desviaciones"}
                </span>
              )}
            </p>
            <ReadingsTable
              rows={COLD_UNITS.map((u, i) => ({
                key: u.key,
                name: u.name,
                location: u.location,
                range: rangeLabel(limitsOf(u)),
                temp: parseTempText(d.values[u.key] ?? ""),
                outOfService: !!d.oos[u.key],
                conforming: states[i] === "ok",
              }))}
              onRow={(key) => {
                setFresh(true);
                change(() => ({
                  step: "readings",
                  active: COLD_UNITS.findIndex((u) => u.key === key),
                }));
              }}
            />
            <p className="flex items-start gap-2 text-[13px] text-ink-3">
              <UserCheck className="mt-0.5 size-4 shrink-0" />
              Registra: {data.userName}. Toca un equipo para corregir su temperatura
              {deviationUnits.length > 0 && " o «Anterior» para revisar las desviaciones"}.
            </p>
          </div>
        )}
      </div>

      {/* Barra fija de lado a lado (como en iPadOS): Anterior · estado · Siguiente / Guardar */}
      <div className="material chrome fixed inset-x-0 bottom-0 z-30 shadow-[0_-1px_0_rgb(0_0_0/0.07),inset_0_1px_0_rgb(255_255_255/0.7)] motion-reduce:transition-none pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:left-[17rem] lg:transition-[left] lg:duration-200 lg:group-data-[collapsed]/shell:left-[4.75rem]">
        <div className="px-5 py-3 sm:px-8 lg:px-10 xl:px-14">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-2 sm:gap-3">
            <Button size="lg" variant="secondary" onClick={back} disabled={stepIndex === 0 || saving} className="min-w-14 sm:min-w-36">
              <ChevronLeft /> <span className="hidden sm:inline">Anterior</span>
            </Button>
            <p className="line-clamp-3 min-w-0 flex-1 text-center text-[13px] leading-tight sm:text-[15px]" aria-live="polite">
              <span className={cn("font-medium tabular-nums", why ? "text-ink" : "text-ink-2")}>{status}</span>
            </p>
            {isLast ? (
              <Button size="lg" variant="brand" onClick={submit} loading={saving} className="max-sm:px-4 sm:min-w-44">
                <CircleCheckBig /> Guardar
                <span className="max-sm:hidden"> ronda</span>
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
