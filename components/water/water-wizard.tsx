"use client";

import { ChevronLeft, ChevronRight, CircleCheckBig, ClipboardList, FileText, History, Info, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { formatISODate, isRealISO } from "@/lib/entries";
import { initials, longDate } from "@/lib/temperatures";
import { cn } from "@/lib/utils";
import { createWaterCheck, type CreatedWaterCheck } from "@/lib/water-actions";
import {
  BACKDATE_DAYS,
  CHLORINE_LEVELS,
  CHLORINE_LIMITS,
  chlorineOk,
  CORRECTIVE_ACTIONS,
  formatPpm,
  formatRange,
  formatWaterFolio,
  parsePhText,
  PH_DECIMALS,
  PH_LIMITS,
  PH_MAX,
  PH_MIN,
  phState,
  WATER_FORMAT,
  WATER_SLUG,
} from "@/lib/water";
import { ui } from "@/components/entries/entry-steps";
import { Button, ButtonLink } from "@/components/ui/button";
import { BackLink, Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input, Textarea } from "@/components/ui/field";
import { applyKey, NumericKeypad } from "@/components/ui/numeric-keypad";

export type WaterWizardData = {
  moduleId: string;
  moduleSlug: string;
  userId: string;
  userName: string;
  today: string;
  minDate: string;
  /** fecha → id del registro vigente (días recientes). */
  taken: Record<string, string>;
  last: { date: string; chlorinePpm: number; ph: number } | null;
};

type Draft = {
  step: "reading" | "deviation";
  date: string;
  chlorine: number | null;
  ph: string;
  observation: string;
  correctiveAction: string;
};

const DRAFT_TTL = 12 * 60 * 60 * 1000;
const noopSubscribe = () => () => {};
const isLevel = (n: unknown): n is number => (CHLORINE_LEVELS as readonly unknown[]).includes(n);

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

/** Aviso de dato faltante junto a la etiqueta del campo (no mueve nada al aparecer). */
function Missing({ children }: { children: ReactNode }) {
  return <span className="ml-2 text-[13px] font-semibold text-amber-800">{children}</span>;
}

export function WaterWizard({ data }: { data: WaterWizardData }) {
  const router = useRouter();
  const storageKey = `fyve:fcal07:${data.userId}`;
  const listHref = `/m/${data.moduleSlug}/${WATER_SLUG}`;

  const [d, setD] = useState<Draft>({ step: "reading", date: data.today, chlorine: null, ph: "", observation: "", correctiveAction: "" });
  const [touched, setTouched] = useState(false);
  /** Intentó avanzar con algo pendiente: se señala junto a cada campo. */
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftDismissed, setDraftDismissed] = useState(false);
  const [result, setResult] = useState<(CreatedWaterCheck & { date: string; chlorine: number; ph: number }) | null>(null);

  const change = (fn: (prev: Draft) => Partial<Draft>) => {
    setTouched(true);
    setD((prev) => ({ ...prev, ...fn(prev) }));
  };

  // Captura a medias en este iPad (sobrevive a una recarga accidental).
  const storedRaw = useSyncExternalStore(
    noopSubscribe,
    () => readStoredDraft(storageKey),
    () => null,
  );
  const stored = useMemo(() => {
    if (!storedRaw) return null;
    try {
      const { draft } = JSON.parse(storedRaw) as { draft: Draft };
      return isLevel(draft.chlorine) || draft.ph ? draft : null;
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

  const ph = phState(d.ph);
  const clBad = d.chlorine !== null && !chlorineOk(d.chlorine);
  const phBad = ph === "bad";
  const deviates = clBad || phBad;
  const takenId = data.taken[d.date];

  const readingBlocker = (): string | null => {
    if (!isRealISO(d.date)) return "Elige una fecha válida";
    if (d.date > data.today) return "La fecha no puede ser futura";
    if (d.date < data.minDate) return `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días`;
    if (takenId) return "Este día ya está registrado";
    if (d.chlorine === null) return "Falta el cloro";
    if (ph === "invalid") return `Revisa el pH (${PH_MIN} a ${PH_MAX})`;
    if (ph === "pending") return d.ph ? "Termina de escribir el pH" : "Falta el pH";
    return null;
  };
  const noteBlocker = (): string | null => {
    if (!d.observation.trim()) return "Describe qué pasó";
    if (!d.correctiveAction.trim()) return "Escribe la acción correctiva";
    return null;
  };

  const submit = async () => {
    const phValue = parsePhText(d.ph);
    if (saving || d.chlorine === null || phValue === null) return;
    const chlorine = d.chlorine;
    setSaving(true);
    try {
      const res = await createWaterCheck({
        moduleId: data.moduleId,
        date: d.date,
        chlorinePpm: chlorine,
        ph: phValue,
        observation: deviates ? d.observation : "",
        correctiveAction: deviates ? d.correctiveAction : "",
      });
      if (!res.ok) {
        const id = res.existingId;
        toast.error(res.error, id ? { action: { label: "Ver", onClick: () => router.push(`${listHref}/${id}`) } } : undefined);
        return;
      }
      clearStoredDraft(storageKey);
      setResult({ ...res.data, date: d.date, chlorine, ph: phValue });
      router.refresh();
    } catch {
      toast.error("No se pudo conectar para guardar la revisión. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const onDeviation = d.step === "deviation" && deviates;
  const why = readingBlocker() ?? (onDeviation ? noteBlocker() : null);
  const savesHere = onDeviation || !deviates;
  /** Botón principal (barra inferior, tecla del teclado y Enter). */
  const advance = () => {
    if (why) {
      setAttempted(true);
      return void toast.error(why);
    }
    toast.dismiss();
    if (savesHere) void submit();
    else change(() => ({ step: "deviation" }));
  };

  const typeKey = (k: string) =>
    change((prev) => {
      const next = applyKey(prev.ph, k, PH_DECIMALS);
      return /^\d{3}/.test(next) ? {} : { ph: next };
    });
  const backspace = () => change((prev) => ({ ph: prev.ph.slice(0, -1) }));

  // Teclado físico (escritorio / teclado del iPad).
  useEffect(() => {
    if (onDeviation || result || saving) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, dialog, [role=dialog]")) return;
      if (/^[0-9.]$/.test(e.key)) typeKey(e.key);
      else if (e.key === "Backspace") backspace();
      // Enter sobre un botón enfocado lo activa a él, no guarda.
      else if (e.key === "Enter" && !t?.closest("button, a")) advance();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // ───────────── Pantalla de éxito ─────────────
  if (result) {
    return (
      <div className="appear mx-auto grid max-w-xl gap-6 py-6 text-center">
        <div className={cn("mx-auto grid size-20 place-items-center rounded-full text-white", result.conforming ? "bg-brand-500" : "bg-amber-500")}>
          {result.conforming ? <CircleCheckBig className="size-11" /> : <TriangleAlert className="size-10" />}
        </div>
        <div>
          <h1>{result.conforming ? "Revisión registrada" : "Registrada fuera de rango"}</h1>
          <p className="mt-1.5 text-ink-2">
            {longDate(result.date)} · {formatWaterFolio(result.folio)}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Cloro residual</div>
            <div className={cn("mt-1 text-2xl font-bold tabular-nums", chlorineOk(result.chlorine) ? "text-brand-700" : "text-red-700")}>
              {formatPpm(result.chlorine)}
            </div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">pH</div>
            <div className={cn("mt-1 text-2xl font-bold tabular-nums", phState(String(result.ph)) === "ok" ? "text-brand-700" : "text-red-700")}>
              {result.ph}
            </div>
          </Card>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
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

  return (
    <div className="mx-auto w-full max-w-5xl pb-[calc(5rem+env(safe-area-inset-bottom))]">
      {/* Mientras se guarda no se puede cambiar nada: lo que se tocara ya no iría en el registro. */}
      <header inert={saving} className={cn("mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 transition-opacity", saving && "opacity-60")}>
        <BackLink href={listHref} className="mb-0">
          Cloro y pH
        </BackLink>
        <div className="min-w-0 flex-1 max-sm:basis-full sm:border-l sm:border-line sm:pl-3">
          <div className="text-[13px] font-medium text-ink-3">{WATER_FORMAT} · Cloro residual y pH en agua</div>
          <h1 className="truncate text-[1.5rem] leading-tight">{onDeviation ? "Fuera de rango" : "Nueva revisión"}</h1>
        </div>
        {onDeviation && <div className="text-[15px] text-ink-2 max-sm:w-full">{longDate(d.date)}</div>}
      </header>

      {offerDraft && stored && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:p-5">
          <History className="size-6 shrink-0 text-amber-700" />
          <p className="min-w-[min(100%,14rem)] flex-1 text-amber-900">Tienes una revisión sin terminar ({longDate(stored.date)}).</p>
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
            onClick={() =>
              change(() => ({
                step: "reading",
                date: isRealISO(stored.date) && stored.date <= data.today && stored.date >= data.minDate ? stored.date : data.today,
                chlorine: isLevel(stored.chlorine) ? stored.chlorine : null,
                ph: typeof stored.ph === "string" ? stored.ph : "",
                observation: stored.observation ?? "",
                correctiveAction: stored.correctiveAction ?? "",
              }))
            }
          >
            Continuar
          </Button>
        </div>
      )}

      <div inert={saving} className={cn("transition-opacity", saving && "opacity-60")}>
        {onDeviation ? (
          <div className="step-forward grid gap-4 rounded-2xl bg-red-50 p-4 ring-1 ring-red-200 sm:p-5">
            <ul className="grid gap-1 font-medium text-red-800">
              {clBad && (
                <li className="flex items-start gap-2.5">
                  <TriangleAlert className="mt-0.5 size-5 shrink-0" />
                  <span>
                    <strong>Cloro: {formatPpm(d.chlorine!)}</strong> — rango {formatRange(CHLORINE_LIMITS)} ppm
                  </span>
                </li>
              )}
              {phBad && (
                <li className="flex items-start gap-2.5">
                  <TriangleAlert className="mt-0.5 size-5 shrink-0" />
                  <span>
                    <strong>pH: {parsePhText(d.ph)}</strong> — rango {formatRange(PH_LIMITS)}
                  </span>
                </li>
              )}
            </ul>
            <label className="grid gap-1.5">
              <span className="text-[15px] font-medium text-ink">
                ¿Qué pasó? (obligatorio)
                {!d.observation.trim() && d.correctiveAction.trim() && <Missing>Describe qué pasó</Missing>}
              </span>
              <Textarea
                value={d.observation}
                onChange={(e) => change(() => ({ observation: e.target.value }))}
                maxLength={500}
                placeholder="Ej. el dosificador estaba apagado, se acabó el cloro…"
                className="min-h-20"
              />
            </label>
            <div className="grid gap-1.5">
              <span className="text-[15px] font-medium text-ink">
                Acción correctiva (obligatorio)
                {!d.correctiveAction.trim() && d.observation.trim() && <Missing>Elige o escribe una</Missing>}
              </span>
              <div className="flex flex-wrap gap-2">
                {CORRECTIVE_ACTIONS.map((a) => {
                  const on = d.correctiveAction === a;
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={on}
                      onClick={() => change(() => ({ correctiveAction: on ? "" : a }))}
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
                value={d.correctiveAction}
                onChange={(e) => change(() => ({ correctiveAction: e.target.value }))}
                maxLength={500}
                placeholder="O escribe la acción tomada"
                aria-label="Acción correctiva"
              />
            </div>
          </div>
        ) : (
          // Horizontal: cloro a la izquierda, pH y teclado a la derecha. Vertical: uno sobre otro, sin desplazar.
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
            <div className="grid min-w-0 gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <span className={ui.label}>Fecha</span>
                  <DatePicker
                    compact
                    label="Fecha de la revisión"
                    value={d.date}
                    min={data.minDate}
                    max={data.today}
                    today={data.today}
                    onChange={(date) => change(() => ({ date }))}
                    bottomInset={88}
                  />
                </div>
                <div className="min-w-0">
                  <span className={ui.label}>Muestrea</span>
                  <div className={cn(ui.group, "flex h-12 items-center gap-3 px-3 text-[17px] font-semibold")}>
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">
                      {initials(data.userName)}
                    </span>
                    <span className="truncate">{data.userName}</span>
                  </div>
                </div>
              </div>

              {takenId && (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-sky-50 px-4 py-3 text-sky-900 ring-1 ring-sky-200">
                  <Info className="size-5 shrink-0" />
                  <p className="min-w-[min(100%,12rem)] flex-1 text-[15px]">
                    {d.date === data.today ? "La revisión de hoy" : "La revisión de este día"} ya está registrada. Elige otra fecha si falta alguna.
                  </p>
                  <ButtonLink href={`${listHref}/${takenId}`} variant="secondary">
                    <FileText /> Ver revisión
                  </ButtonLink>
                </div>
              )}

              <section aria-labelledby="cloro-label">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 px-1">
                  <h2 id="cloro-label" className="text-[17px] font-semibold">
                    Cloro residual
                    {d.chlorine === null && (attempted || d.ph) && <Missing>Elige uno</Missing>}
                  </h2>
                  <span className="text-[13px] text-ink-2">Rango: {formatRange(CHLORINE_LIMITS)} ppm</span>
                </div>
                <div role="group" aria-labelledby="cloro-label" className="grid grid-cols-3 gap-2.5">
                  {CHLORINE_LEVELS.map((level) => {
                    const on = d.chlorine === level;
                    const ok = chlorineOk(level);
                    return (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${formatPpm(level)}, ${ok ? "en rango" : "fuera de rango"}`}
                        onClick={() => change(() => ({ chlorine: level }))}
                        className={cn(
                          "pressable relative flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-3 lg:min-h-28",
                          on ? (ok ? ui.selected : "bg-red-50 ring-2 ring-red-500 ring-inset shadow-[0_0_0_4px_var(--color-red-100)]") : ui.raised,
                        )}
                      >
                        <span className={cn("text-[1.75rem] leading-none font-bold tabular-nums", on && (ok ? "text-brand-800" : "text-red-700"))}>{level}</span>
                        <span className={cn("text-[13px] leading-tight", on ? (ok ? "font-semibold text-brand-700" : "font-semibold text-red-700") : "text-ink-3")}>
                          {on && !ok ? "Fuera de rango" : "ppm"}
                        </span>
                        {on && (
                          <span className="absolute top-2 right-2">
                            {ok ? <CircleCheckBig className="size-5 text-brand-600" /> : <TriangleAlert className="size-5 text-red-600" />}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {data.last && (
                <p className="px-1 text-[13px] text-ink-3 tabular-nums">
                  Última revisión ({formatISODate(data.last.date, { day: "numeric", month: "short" })}): {formatPpm(data.last.chlorinePpm)} · pH {data.last.ph}
                </p>
              )}
            </div>

            <section aria-labelledby="ph-label" className="grid gap-3 rounded-2xl bg-ink/[0.035] p-3 ring-1 ring-ink/[0.06] sm:p-4">
              <div className="flex items-baseline justify-between gap-3 px-1">
                <h2 id="ph-label" className="text-[17px] font-semibold">
                  pH
                </h2>
                <span className="text-[13px] text-ink-2">Rango: {formatRange(PH_LIMITS)}</span>
              </div>
              {/* Altura fija: el teclado nunca se mueve entre toques. */}
              <div
                className={cn(
                  "flex h-16 items-center justify-end rounded-xl bg-surface px-4 ring-2 ring-inset",
                  ph === "ok" ? "ring-brand-500" : ph === "pending" ? "ring-ink/15" : "ring-red-400",
                )}
                aria-live="polite"
              >
                {(phBad || ph === "invalid") && (
                  <span className="mr-auto flex items-center gap-1.5 text-[15px] leading-tight font-semibold text-red-700">
                    <TriangleAlert className="size-5 shrink-0" /> {phBad ? "Fuera de rango" : `Revisa: de ${PH_MIN} a ${PH_MAX}`}
                  </span>
                )}
                {ph === "pending" && (attempted || d.chlorine !== null) && (
                  <span className="mr-auto text-[15px] font-semibold text-amber-800">{d.ph ? "Termina de escribirlo" : "Falta el pH"}</span>
                )}
                {ph === "ok" && (
                  <span className="mr-auto flex items-center gap-1.5 text-[15px] font-semibold text-brand-700">
                    <CircleCheckBig className="size-5 shrink-0" /> En rango
                  </span>
                )}
                <span className={cn("text-[2.25rem] font-bold tabular-nums", !d.ph && "text-ink-3/50", (phBad || ph === "invalid") && "text-red-700")}>
                  {d.ph || "0.0"}
                </span>
              </div>
              <NumericKeypad
                onKey={typeKey}
                onBackspace={backspace}
                onNext={advance}
                nextLabel={<span className="text-[15px]">{savesHere ? "Guardar" : "Siguiente"}</span>}
              />
            </section>
          </div>
        )}
      </div>

      {/* Barra fija de lado a lado (como en iPadOS): estado · Guardar / Siguiente */}
      <div className="material chrome fixed inset-x-0 bottom-0 z-30 shadow-[0_-1px_0_rgb(0_0_0/0.07),inset_0_1px_0_rgb(255_255_255/0.7)] motion-reduce:transition-none pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:left-[17rem] lg:transition-[left] lg:duration-200 lg:group-data-[collapsed]/shell:left-[4.75rem]">
        <div className="px-5 py-3 sm:px-8 lg:px-10 xl:px-14">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-2 sm:gap-3">
            {onDeviation && (
              <Button
                size="lg"
                variant="secondary"
                aria-label="Anterior"
                onClick={() => change(() => ({ step: "reading" }))}
                disabled={saving}
                className="min-w-14 sm:min-w-36"
              >
                <ChevronLeft /> <span className="hidden sm:inline">Anterior</span>
              </Button>
            )}
            <p
              className={cn("line-clamp-3 min-w-0 flex-1 text-[15px] leading-tight font-medium", onDeviation && "text-center", why ? "text-ink" : "text-ink-2")}
              aria-live="polite"
            >
              {why ?? (onDeviation ? "Listo para guardar" : deviates ? "Falta explicar la desviación" : "Todo en rango")}
            </p>
            <Button size="lg" variant="brand" onClick={advance} disabled={!!why} loading={saving} className="max-sm:px-4 sm:min-w-44">
              {savesHere ? (
                <>
                  <CircleCheckBig />
                  <span>
                    Guardar<span className="max-sm:hidden"> revisión</span>
                  </span>
                </>
              ) : (
                <>
                  Siguiente <ChevronRight />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
