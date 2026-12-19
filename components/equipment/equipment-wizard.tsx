"use client";

import { ChevronLeft, ChevronRight, CircleCheckBig, ClipboardList, FileText, History, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { isRealISO, formatISODate } from "@/lib/entries";
import { BACKDATE_DAYS, CORRECTIVE_ACTIONS, EQUIPMENT_FORMAT, EQUIPMENT_SLUG, formatEquipmentFolio, isDue, reviewStatus, type Review, type ReviewStatus } from "@/lib/equipment";
import { createEquipmentLog, type CreatedEquipmentLog } from "@/lib/equipment-actions";
import { answerKey, dueLabel, FREQUENCIES, type FrequencyKey } from "@/lib/frequency";
import { longDate } from "@/lib/temperatures";
import { cn } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { Button, ButtonLink } from "@/components/ui/button";
import { BackLink, Card } from "@/components/ui/card";
import { CheckRow } from "@/components/ui/check-row";
import { DatePicker } from "@/components/ui/date-picker";
import { EMPTY_NOTE, IssueChips, IssueNoteCard, noteBlocker, type Note } from "@/components/ui/issue-note";

type Item = { id: string; name: string; frequency: FrequencyKey; trackedSince: string };
type DueItem = Item & { status: ReviewStatus };

export type EquipmentWizardData = {
  moduleId: string;
  moduleSlug: string;
  userId: string;
  userName: string;
  today: string;
  minDate: string;
  items: Item[];
  /** Fecha → id del registro vigente (días recientes). */
  taken: Record<string, string>;
  /** Revisiones recientes de cada equipo no diario. */
  reviews: Record<string, Review[]>;
  /** Primer registro. */
  since: string | null;
};

type StepKey = "review" | "issues";
type Draft = {
  step: StepKey;
  date: string;
  /** Respuestas y notas van por `answerKey`: si el equipo cambia mientras se llena, hay que volver a confirmarlo. */
  answers: Record<string, boolean>;
  notes: Record<string, Note>;
  /** Falla que se está explicando. */
  issue: number;
};

const DRAFT_TTL = 12 * 60 * 60 * 1000;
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

export function EquipmentWizard({ data }: { data: EquipmentWizardData }) {
  const router = useRouter();
  const storageKey = `fyve:equipos:${data.userId}`;
  const listHref = `/m/${data.moduleSlug}/${EQUIPMENT_SLUG}`;

  const [d, setD] = useState<Draft>({ step: "review", date: data.today, answers: {}, notes: {}, issue: 0 });
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<(CreatedEquipmentLog & { date: string }) | null>(null);
  const [draftDismissed, setDraftDismissed] = useState(false);
  /** Tras intentar avanzar con la explicación incompleta, el error sale junto a cada campo. */
  const [showErrors, setShowErrors] = useState(false);

  // ───────────── Derivado de la lista vigente ─────────────
  const daily = data.items.filter((i) => i.frequency === "DIARIO");
  const due: DueItem[] = data.items
    .filter((i) => i.frequency !== "DIARIO")
    .map((i) => ({ ...i, status: reviewStatus(i, d.date, data.reviews[i.id] ?? [], data.since) }))
    .filter((i) => isDue(i.status));
  const answerOf = (i: Item): boolean | null => d.answers[answerKey(i)] ?? null;
  const noteOf = (i: Item): Note => d.notes[answerKey(i)] ?? EMPTY_NOTE;
  const answered = [...daily, ...due].filter((i) => answerOf(i) !== null);
  const failures = answered.filter((i) => answerOf(i) === false);
  const unanswered = daily.filter((i) => answerOf(i) === null).length;
  const takenId = data.taken[d.date];

  const step: StepKey = d.step === "issues" && failures.length ? "issues" : "review";
  const cursor = Math.min(Math.max(d.issue, 0), Math.max(failures.length - 1, 0));
  const issueItem = failures[cursor];
  const firstBadNote = failures.findIndex((i) => noteBlocker(noteOf(i)) !== null);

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
      const ok = isRealISO(draft.date) && draft.date <= data.today && draft.date >= data.minDate && !data.taken[draft.date];
      return ok && Object.keys(draft.answers ?? {}).length ? draft : null;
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
  }, [step, cursor, result]);

  const change = (fn: (prev: Draft) => Partial<Draft>) => {
    setTouched(true);
    setD((prev) => ({ ...prev, ...fn(prev) }));
  };
  const go = (to: StepKey, issue = 0) => {
    toast.dismiss();
    setShowErrors(false);
    change(() => ({ step: to, issue }));
  };

  const answer = (i: Item, ok: boolean) =>
    change((prev) => {
      const answers = { ...prev.answers };
      const key = answerKey(i);
      // Lo no diario es opcional: tocar la misma respuesta la quita.
      if (i.frequency !== "DIARIO" && answers[key] === ok) delete answers[key];
      else answers[key] = ok;
      return { answers };
    });

  // ───────────── Qué falta ─────────────
  const reviewBlocker = (): string | null => {
    if (!isRealISO(d.date) || d.date > data.today) return "Elige una fecha válida";
    if (d.date < data.minDate) return `Solo se pueden capturar los últimos ${BACKDATE_DAYS} días`;
    if (takenId) return "Ese día ya está registrado";
    if (unanswered) return unanswered === 1 ? "Falta 1 equipo" : `Faltan ${unanswered} equipos`;
    if (answered.length === 0) return "Revisa al menos un equipo";
    return null;
  };
  const blocker = step === "review" ? reviewBlocker() : issueItem ? noteBlocker(noteOf(issueItem)) : null;
  /** En «Fallas», la última que falta por explicar: de aquí se guarda. */
  const othersPending = failures.some((i, n) => n !== cursor && noteBlocker(noteOf(i)) !== null);
  const canSave = step === "review" ? failures.length === 0 : !othersPending;

  const next = () => {
    if (step === "review") return blocker ? void toast.error(blocker) : go("issues", Math.max(firstBadNote, 0));
    if (blocker) return setShowErrors(true);
    const after = failures.findIndex((i, n) => n > cursor && noteBlocker(noteOf(i)) !== null);
    go("issues", after !== -1 ? after : Math.max(firstBadNote, 0));
  };
  const back = () => (cursor > 0 ? go("issues", cursor - 1) : go("review"));

  const submit = async () => {
    if (step === "issues" && blocker) return setShowErrors(true);
    const why = reviewBlocker();
    if (why) {
      go("review");
      return void toast.error(why);
    }
    setSaving(true);
    try {
      const res = await createEquipmentLog({
        moduleId: data.moduleId,
        date: d.date,
        rows: answered.map((i) => ({ itemId: i.id, name: i.name, frequency: i.frequency, ok: answerOf(i)!, ...(answerOf(i) ? EMPTY_NOTE : noteOf(i)) })),
      });
      if (!res.ok) {
        const { existingId } = res;
        toast.error(res.error, existingId ? { action: { label: "Ver", onClick: () => router.push(`${listHref}/${existingId}`) } } : undefined);
        // La lista cambió o alguien más ya lo registró: datos nuevos, sin perder lo capturado.
        if (res.stale || existingId) {
          change(() => ({ step: "review" }));
          router.refresh();
        }
        return;
      }
      clearStoredDraft(storageKey);
      setResult({ ...res.data, date: d.date });
      router.refresh();
    } catch {
      toast.error("No se pudo conectar para guardar. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  // ───────────── Pantalla de éxito ─────────────
  if (result) {
    const ok = result.failures === 0;
    return (
      <div className="appear mx-auto grid max-w-xl gap-6 py-6 text-center">
        <div className={cn("mx-auto grid size-20 place-items-center rounded-full text-white", ok ? "bg-brand-500" : "bg-amber-500")}>
          {ok ? <CircleCheckBig className="size-11" /> : <TriangleAlert className="size-10" />}
        </div>
        <div>
          <h1>{ok ? "Inspección registrada" : "Registrada con fallas"}</h1>
          <p className="mt-1.5 text-ink-2">{longDate(result.date)}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Folio</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{formatEquipmentFolio(result.folio)}</div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Con falla</div>
            <div className={cn("mt-1 text-xl font-semibold tabular-nums", !ok && "text-red-700")}>{ok ? "Ninguno" : result.failures}</div>
          </Card>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <ButtonLink size="lg" variant="brand" href={listHref} className="max-sm:px-3">
            <ClipboardList /> Listo
          </ButtonLink>
          <ButtonLink size="lg" variant="secondary" href={`${listHref}/${result.id}`} className="max-sm:px-3">
            <FileText /> Ver registro
          </ButtonLink>
        </div>
      </div>
    );
  }

  const status =
    blocker ??
    (step === "issues"
      ? `${cursor + 1} de ${failures.length} con falla`
      : failures.length
        ? `${failures.length} con falla${firstBadNote === -1 ? "" : ": falta explicar"}`
        : `${answered.length} ${answered.length === 1 ? "equipo funciona" : "equipos funcionan"} bien`);

  return (
    <div className="mx-auto w-full max-w-5xl pb-[calc(3rem+env(safe-area-inset-bottom))]">
      {/* Mientras se guarda no se puede cambiar nada: lo que se tocara ya no iría en el registro. */}
      <header inert={saving} className={cn("mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 transition-opacity", saving && "opacity-60")}>
        <BackLink href={listHref} className="mb-0">
          Inspección
        </BackLink>
        <div className="min-w-0 flex-1 max-sm:basis-full sm:border-l sm:border-line sm:pl-3">
          <div className="text-[13px] font-medium text-ink-3">{EQUIPMENT_FORMAT} · Equipos</div>
          <h1 className="truncate text-[1.5rem] leading-tight">{step === "review" ? "¿Funciona bien?" : "Equipos con falla"}</h1>
        </div>
        {step === "issues" ? (
          <div className="text-[15px] text-ink-2 max-sm:w-full">{longDate(d.date)}</div>
        ) : (
        <div className="mt-2 grid w-full gap-3 sm:grid-cols-2 sm:gap-4 lg:mt-0 lg:w-auto lg:grid-cols-[14.5rem_auto] lg:gap-3">
          <DatePicker label="Fecha de la inspección" value={d.date} min={data.minDate} max={data.today} today={data.today} onChange={(date) => change(() => ({ date }))} bottomInset={88} />
          {daily.length > 0 && !takenId && (
            <button
              type="button"
              onClick={() => change((prev) => ({ answers: { ...Object.fromEntries(daily.map((i) => [answerKey(i), true])), ...prev.answers } }))}
              disabled={unanswered === 0}
              className={cn(
                "pressable flex h-14 w-full items-center justify-center gap-3 rounded-2xl px-5 text-xl font-semibold lg:text-[17px]",
                unanswered === 0
                  ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200 ring-inset"
                  : "bg-brand-500 text-white shadow-[0_6px_16px_-8px_var(--color-brand-600)] hover:bg-brand-600 active:bg-brand-700",
              )}
            >
              <CircleCheckBig className="size-7 lg:size-6" />
              {unanswered === 0 ? "Todo respondido" : unanswered === daily.length ? "Todo funciona bien" : "Lo demás funciona bien"}
            </button>
          )}
        </div>
        )}
      </header>

      {offerDraft && stored && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:p-5">
          <History className="size-6 shrink-0 text-amber-700" />
          <p className="min-w-[min(100%,14rem)] flex-1 text-amber-900">Tienes una inspección sin terminar: {longDate(stored.date).toLowerCase()}.</p>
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
              setTouched(true);
              setD({ step: stored.step === "issues" ? "issues" : "review", date: stored.date, answers: stored.answers ?? {}, notes: stored.notes ?? {}, issue: Number(stored.issue) || 0 });
            }}
          >
            Continuar
          </Button>
        </div>
      )}

      <div key={step} inert={saving} className={cn("transition-opacity", step === "issues" ? "step-forward" : touched && "step-back", saving && "opacity-60")}>
        {step === "review" ? (
          <div className="grid gap-4 lg:gap-3">
            {takenId ? (
              <Card className="grid justify-items-center gap-3 p-6 text-center sm:p-8">
                <span className="grid size-16 place-items-center rounded-full bg-brand-500 text-white">
                  <CircleCheckBig className="size-9" />
                </span>
                <div>
                  <h2 className="text-xl">La inspección de ese día ya está registrada</h2>
                  <p className="mt-1 text-ink-2">{longDate(d.date)}. Para capturar otro día, cambia la fecha.</p>
                </div>
                <Link href={`${listHref}/${takenId}`} className="pressable inline-flex h-12 items-center gap-2 rounded-full bg-ink/[0.06] px-5 font-semibold [&_svg]:size-5">
                  <FileText /> Ver registro
                </Link>
              </Card>
            ) : (
              <>
                {daily.length > 0 && (
                  <Columns items={daily}>{(i) => <CheckRow key={i.id} label={i.name} value={answerOf(i)} onAnswer={(ok) => answer(i, ok)} />}</Columns>
                )}
                {due.length > 0 && (
                  <section aria-labelledby="due-h">
                    <h2 id="due-h" className="mb-1.5 px-1 text-[15px] font-semibold text-ink-2">
                      También toca revisar <span className="font-normal text-ink-3">· solo si lo revisaste {d.date === data.today ? "hoy" : "ese día"}</span>
                    </h2>
                    <Columns items={due}>{(i) => <CheckRow key={i.id} label={i.name} hint={<DueHint item={i} date={d.date} />} value={answerOf(i)} onAnswer={(ok) => answer(i, ok)} />}</Columns>
                  </section>
                )}
                {data.items.length === 0 && <Card className="p-6 text-center text-ink-2">No hay equipos en la lista. Un administrador puede agregarlos en «Equipos».</Card>}
              </>
            )}
          </div>
        ) : (
          <div className="grid gap-3">
            {failures.length > 1 && (
              <IssueChips label="Equipos con falla" current={cursor} onSelect={(n) => go("issues", n)} items={failures.map((i) => ({ id: i.id, label: i.name, done: noteBlocker(noteOf(i)) === null }))} />
            )}
            <IssueNoteCard
              key={issueItem.id}
              subject={issueItem.name}
              note={noteOf(issueItem)}
              showErrors={showErrors}
              actions={CORRECTIVE_ACTIONS}
              placeholder="Ej. no enciende, no enfría, hace ruido, está roto…"
              onChange={(patch) => change((prev) => ({ notes: { ...prev.notes, [answerKey(issueItem)]: { ...(prev.notes[answerKey(issueItem)] ?? EMPTY_NOTE), ...patch } } }))}
            >
              <strong>{issueItem.name}</strong>: no funciona bien.
            </IssueNoteCard>
          </div>
        )}
      </div>

      {/* Barra fija de lado a lado (como en iPadOS): Anterior · estado · Siguiente / Guardar */}
      <div className="material chrome fixed inset-x-0 bottom-0 z-30 shadow-[0_-1px_0_rgb(0_0_0/0.07),inset_0_1px_0_rgb(255_255_255/0.7)] motion-reduce:transition-none pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:left-[17rem] lg:transition-[left] lg:duration-200 lg:group-data-[collapsed]/shell:left-[4.75rem]">
        <div className="px-5 py-3 sm:px-8 lg:px-10 xl:px-14">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-2 sm:gap-3">
            {step === "issues" && (
              <Button size="lg" variant="secondary" onClick={back} disabled={saving} aria-label="Anterior" className="min-w-14 sm:min-w-36">
                <ChevronLeft /> <span className="hidden sm:inline">Anterior</span>
              </Button>
            )}
            <p className={cn("line-clamp-3 min-w-0 flex-1 text-[13px] leading-tight sm:text-[15px]", step === "issues" && "text-center")} aria-live="polite">
              <span className={cn("block font-medium tabular-nums", blocker ? "text-ink" : "text-ink-2")}>{status}</span>
              {step === "review" && <span className="mt-0.5 block truncate text-[13px] text-ink-3">Revisa: {data.userName}</span>}
            </p>
            {canSave ? (
              <Button size="lg" variant="brand" onClick={submit} loading={saving} disabled={step === "review" && !!blocker} className="max-sm:px-4 sm:min-w-44">
                <CircleCheckBig /> Guardar
              </Button>
            ) : (
              <Button size="lg" variant="brand" onClick={next} disabled={step === "review" && !!blocker} className="max-sm:px-4 sm:min-w-36">
                Siguiente <ChevronRight />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Dos columnas en iPad, en el orden del papel: se lee hacia abajo y luego a la derecha. */
function Columns<T>({ items, children }: { items: T[]; children: (item: T) => React.ReactNode }) {
  const half = Math.ceil(items.length / 2);
  return (
    <div className="grid gap-2 md:grid-cols-2 md:items-start md:gap-4">
      {[items.slice(0, half), items.slice(half)].map(
        (rows, n) =>
          rows.length > 0 && (
            // En horizontal, filas más juntas (los botones siguen en 44 px) para que quepa sin desplazar.
            <div key={n} className={cn(ui.group, "divide-y divide-line [&>div]:leading-tight [&>div>span]:leading-tight lg:[&>div]:min-h-0 lg:[&>div]:py-0.5")}>
              {rows.map(children)}
            </div>
          ),
      )}
    </div>
  );
}

/** "dom 20": el periodo siempre es el de la fecha, así que sobra el mes. */
const shortDay = (iso: string) => formatISODate(iso, { weekday: "short", day: "numeric" }).replace(",", "");

function DueHint({ item, date }: { item: DueItem; date: string }) {
  const f = FREQUENCIES[item.frequency];
  if (item.status.failedOn)
    return (
      <span className="font-semibold text-red-700">
        {f.label} · con falla el {shortDay(item.status.failedOn)}
      </span>
    );
  if (item.status.overdue) return <span className="font-semibold text-amber-700">{f.label} · atrasado</span>;
  return (
    <>
      {f.label} · {item.status.due === date ? dueLabel(item.status.due, date) : `vence el ${shortDay(item.status.due)}`}
    </>
  );
}
