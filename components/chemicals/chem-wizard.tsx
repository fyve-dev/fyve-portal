"use client";

import { ArrowDownToLine, ArrowUpFromLine, Check, ChevronLeft, ChevronRight, CircleCheckBig, ClipboardList, FileText, FlaskConical, History, Plus, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import {
  BACKDATE_DAYS,
  CHEM_FORMAT,
  CHEM_SLUG,
  dayOf,
  formatAmount,
  formatChemFolio,
  isTime,
  localToDate,
  MAX_QUANTITY,
  MOVEMENT_TYPES,
  parseAmount,
  timeOf,
  type MeasureKey,
  type UnitScale,
} from "@/lib/chemicals";
import { createMovement, type CreatedMovement } from "@/lib/chemicals-actions";
import { isRealISO } from "@/lib/entries";
import { cn, normalize } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { WorkerNameDialog } from "@/components/hygiene/worker-dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { BackLink, Badge, Card, EmptyState } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchBar } from "@/components/ui/search-bar";
import { SearchSelect } from "@/components/ui/search-select";
import { SegmentedControl } from "@/components/ui/segmented";
import { AmountInput } from "./amount-input";
import { AreaDialog } from "./area-dialog";
import { ChemicalDialog } from "./chemical-dialog";

type WizardChemical = {
  id: string;
  name: string;
  brand: string | null;
  measure: MeasureKey;
  physicalHazard: string | null;
  hazardCodes: string | null;
  incompatibility: string | null;
  balance: number;
};
type Item = { id: string; name: string };
export type ChemWizardData = {
  moduleId: string;
  moduleSlug: string;
  userId: string;
  userName: string;
  today: string;
  minDate: string;
  chemicals: WizardChemical[];
  workers: Item[];
  areas: Item[];
};

type Draft = {
  step: number;
  type: "ENTRADA" | "SALIDA";
  chemicalId: string;
  amount: string;
  scale: UnitScale;
  workerId: string;
  areaId: string;
  /** "now": la hora se toma al guardar. */
  when: "now" | "other";
  date: string;
  time: string;
  observations: string;
};

const STEPS = ["Químico", "Cantidad", "Quién y cuándo"] as const;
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

/** Agrega al catálogo recibido lo que se acaba de dar de alta y aún no llega del servidor. */
const withAdded = <T extends Item>(list: T[], added: T[]) => [...list, ...added.filter((a) => !list.some((x) => x.id === a.id))];

export function ChemWizard({ data }: { data: ChemWizardData }) {
  const router = useRouter();
  const storageKey = `fyve:fcal27:${data.userId}`;
  const emptyDraft = (keep: Partial<Draft> = {}): Draft => ({
    step: 0,
    type: "SALIDA",
    chemicalId: "",
    amount: "",
    scale: "base",
    workerId: "",
    areaId: "",
    when: "now",
    date: data.today,
    time: "",
    observations: "",
    ...keep,
  });

  const [d, setD] = useState<Draft>(emptyDraft);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<(CreatedMovement & { type: Draft["type"]; chemical: WizardChemical; quantity: number }) | null>(null);
  const [draftDismissed, setDraftDismissed] = useState(false);
  const [adding, setAdding] = useState<"chemical" | "worker" | "area" | null>(null);
  const [newWorkers, setNewWorkers] = useState<Item[]>([]);
  const [newAreas, setNewAreas] = useState<Item[]>([]);
  const workers = withAdded(data.workers, newWorkers);
  const areas = withAdded(data.areas, newAreas);

  const [prevStep, setPrevStep] = useState(d.step);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  if (d.step !== prevStep) {
    setDir(d.step > prevStep ? "forward" : "back");
    setPrevStep(d.step);
  }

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
      return draft.chemicalId ? draft : null;
    } catch {
      return null;
    }
  }, [storedRaw]);
  const storedChemical = stored && data.chemicals.find((c) => c.id === stored.chemicalId);
  const offerDraft = !!stored && !!storedChemical && !touched && !result && !draftDismissed;
  const forgetDraft = () => {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      /* Almacenamiento no disponible. */
    }
  };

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

  const change = (patch: Partial<Draft>) => {
    setTouched(true);
    setD((prev) => ({ ...prev, ...patch }));
  };
  const go = (step: number) => {
    toast.dismiss();
    change({ step });
  };

  const isExit = d.type === "SALIDA";
  const chemical = data.chemicals.find((c) => c.id === d.chemicalId);
  const quantity = parseAmount(d.amount, d.scale);
  const after = chemical && quantity !== null ? chemical.balance + (isExit ? -quantity : quantity) : null;

  const blocker = (step: number): string | null => {
    if (step === 0) {
      if (!chemical) return "Elige el químico";
      if (isExit && chemical.balance <= 0) return `No queda ${chemical.name}: registra primero la entrada`;
      return null;
    }
    if (step === 1) {
      if (!quantity) return "Escribe la cantidad";
      if (quantity > MAX_QUANTITY) return "Es demasiado: revisa la unidad";
      if (isExit && chemical && quantity > chemical.balance) return `Solo quedan ${formatAmount(chemical.balance, chemical.measure)}`;
      return null;
    }
    if (!workers.some((w) => w.id === d.workerId)) return "Elige quién lo hizo";
    if (isExit && !areas.some((a) => a.id === d.areaId)) return "Elige el área de uso";
    if (d.when === "other") {
      if (!isRealISO(d.date) || d.date < data.minDate) return `Elige una fecha de los últimos ${BACKDATE_DAYS} días`;
      if (!isTime(d.time)) return "Elige la hora";
    }
    return null;
  };

  const next = () => {
    const why = blocker(d.step);
    if (why) return void toast.error(why);
    go(d.step + 1);
  };

  const submit = async () => {
    const bad = STEPS.findIndex((_, i) => blocker(i));
    if (bad !== -1 || !chemical || !quantity) {
      if (bad !== -1 && bad !== d.step) go(bad);
      return void toast.error(blocker(Math.max(bad, 0)) ?? "Revisa los datos");
    }
    const now = new Date();
    if (d.when === "other" && localToDate(d.date, d.time) > now) return void toast.error("La fecha y hora no pueden ser futuras");
    setSaving(true);
    try {
      const res = await createMovement({
        moduleId: data.moduleId,
        type: d.type,
        chemicalId: chemical.id,
        quantity,
        workerId: d.workerId,
        areaId: isExit ? d.areaId : "",
        date: d.when === "now" ? dayOf(now) : d.date,
        time: d.when === "now" ? timeOf(now) : d.time,
        observations: d.observations,
      });
      if (!res.ok) {
        // Pudo cambiar el saldo o un catálogo mientras se capturaba.
        router.refresh();
        return void toast.error(res.error);
      }
      forgetDraft();
      setResult({ ...res.data!, type: d.type, chemical, quantity });
      router.refresh();
    } catch {
      toast.error("No se pudo conectar para guardar el movimiento. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const listHref = `/m/${data.moduleSlug}/${CHEM_SLUG}`;

  // ───────────── Pantalla de éxito ─────────────
  if (result) {
    return (
      <div className="appear mx-auto grid max-w-xl gap-6 py-6 text-center">
        <div className="mx-auto grid size-20 place-items-center rounded-full bg-brand-500 text-white">
          <CircleCheckBig className="size-11" />
        </div>
        <div>
          <h1>{MOVEMENT_TYPES[result.type].label} registrada</h1>
          <p className="mt-1.5 text-ink-2">
            {formatAmount(result.quantity, result.chemical.measure)} de {result.chemical.name}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Folio</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{formatChemFolio(result.folio)}</div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Quedan</div>
            <div className={cn("mt-1 text-xl font-semibold tabular-nums", result.balance === 0 && "text-red-700")}>
              {formatAmount(result.balance, result.chemical.measure)}
            </div>
          </Card>
        </div>
        <Button
          size="lg"
          variant="brand"
          onClick={() => {
            // Casi siempre se capturan varios de la misma persona: se conservan tipo, persona y área.
            setResult(null);
            setTouched(false);
            setDraftDismissed(true);
            setD(emptyDraft({ type: d.type, workerId: d.workerId, areaId: d.areaId }));
          }}
        >
          <Plus /> Registrar otro
        </Button>
        <div className="grid grid-cols-2 gap-3">
          <ButtonLink size="lg" variant="secondary" href={`${listHref}/${result.id}`} className="max-sm:px-3">
            <FileText /> Ver registro
          </ButtonLink>
          <ButtonLink size="lg" variant="secondary" href={listHref} className="max-sm:px-3">
            <ClipboardList /> Inventario
          </ButtonLink>
        </div>
      </div>
    );
  }

  const why = blocker(d.step);
  const isLast = d.step === STEPS.length - 1;

  return (
    <div className="mx-auto w-full max-w-4xl pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <header className="mb-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BackLink href={listHref} className="mb-0">
            Químicos
          </BackLink>
          <div className="min-w-0 flex-1 max-sm:basis-full sm:border-l sm:border-line sm:pl-3">
            <div className="text-[13px] font-medium text-ink-3">{CHEM_FORMAT} · Despacho de sustancias químicas</div>
            <h1 className="truncate text-[1.5rem] leading-tight">{d.step === 0 ? "Nuevo movimiento" : STEPS[d.step]}</h1>
          </div>
        </div>
        <ol className="mt-2 grid grid-cols-3 gap-2" aria-label="Pasos">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                disabled={i > d.step}
                onClick={() => go(i)}
                aria-current={i === d.step ? "step" : undefined}
                aria-label={`Paso ${i + 1}: ${s}`}
                className="flex h-11 w-full flex-col justify-center gap-1 disabled:cursor-default"
              >
                <span className={cn("h-1.5 rounded-full transition-colors", i <= d.step ? "bg-brand-500" : "bg-ink/10")} />
                <span className={cn("truncate text-[13px]", i === d.step ? "font-semibold text-ink" : "text-ink-3")}>{s}</span>
              </button>
            </li>
          ))}
        </ol>
      </header>

      {offerDraft && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:p-5">
          <History className="size-6 shrink-0 text-amber-700" />
          <p className="min-w-[min(100%,14rem)] flex-1 text-amber-900">
            Tienes una {MOVEMENT_TYPES[stored.type]?.label.toLowerCase()} de {storedChemical.name} sin terminar.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              forgetDraft();
              setDraftDismissed(true);
            }}
          >
            Descartar
          </Button>
          <Button
            variant="brand"
            onClick={() => {
              setTouched(true);
              setD(emptyDraft({ ...stored, step: Math.min(Math.max(Number(stored.step) || 0, 0), STEPS.length - 1) }));
            }}
          >
            Continuar
          </Button>
        </div>
      )}

      <div key={d.step} className={dir === "forward" ? "step-forward" : "step-back"}>
        {d.step === 0 && (
          <ChemicalStep
            type={d.type}
            onType={(type) => change({ type })}
            chemicals={data.chemicals}
            selectedId={d.chemicalId}
            onPick={(c) => change(c.id === d.chemicalId ? {} : { chemicalId: c.id, amount: "", scale: "base" })}
            onAdd={() => setAdding("chemical")}
          />
        )}

        {d.step === 1 && chemical && (
          <div className="grid gap-4">
            <ChemicalBanner chemical={chemical} type={d.type} />
            <AmountInput
              label={isExit ? "Cantidad que salió" : "Cantidad que entró"}
              measure={chemical.measure}
              scale={d.scale}
              value={d.amount}
              onScale={(scale) => change({ scale })}
              onValue={(amount) => change({ amount })}
              onNext={next}
            >
              <div className="grid gap-1.5 tabular-nums" aria-live="polite">
                <div className="flex justify-between gap-3 text-[15px] text-ink-2">
                  <span>Hay</span>
                  <span>{formatAmount(chemical.balance, chemical.measure)}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-semibold text-ink-2">Quedarán</span>
                  <span className={cn("text-2xl font-bold", after !== null && after < 0 && "text-red-700")}>
                    {after !== null && after < 0 ? "No alcanza" : formatAmount(after ?? chemical.balance, chemical.measure)}
                  </span>
                </div>
              </div>
            </AmountInput>
          </div>
        )}

        {d.step === 2 && chemical && (
          <div className="grid gap-5">
            <ChemicalBanner chemical={chemical} type={d.type} quantity={quantity} />
            <div className={cn("grid gap-5", isExit && "md:grid-cols-2")}>
              <PickField
                label={isExit ? "¿Quién lo sacó?" : "¿Quién lo agregó?"}
                value={d.workerId}
                onChange={(workerId) => change({ workerId })}
                items={workers}
                placeholder="Elegir trabajador"
                addLabel="Agregar trabajador"
                onAdd={() => setAdding("worker")}
              />
              {isExit && (
                <PickField
                  label="Área de uso"
                  value={d.areaId}
                  onChange={(areaId) => change({ areaId })}
                  items={areas}
                  placeholder="Elegir área"
                  addLabel="Agregar área"
                  onAdd={() => setAdding("area")}
                />
              )}
            </div>
            {/* En horizontal van lado a lado para que el paso quepa sin desplazarse. */}
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
              <section>
                <span className={ui.label}>¿Cuándo?</span>
                <SegmentedControl
                  aria-label="Cuándo"
                  size="lg"
                  fullWidth
                  value={d.when}
                  onChange={(when) => change(when === "other" && !d.time ? { when, time: timeOf(new Date()) } : { when })}
                  options={[
                    { value: "now", label: "Ahora" },
                    { value: "other", label: "Otra fecha" },
                  ]}
                />
              </section>
              {d.when === "other" && (
                <div className="-mt-2 grid gap-3 sm:grid-cols-2 lg:order-last lg:col-span-2">
                  <DatePicker label="Fecha" value={d.date} min={data.minDate} max={data.today} bottomInset={96} onChange={(date) => change({ date })} />
                  <label className={cn(ui.field, "flex h-14 items-center gap-3 px-4")}>
                    <span className="text-[15px] font-semibold text-ink-2">Hora</span>
                    <input
                      type="time"
                      value={d.time}
                      onChange={(e) => change({ time: e.target.value.slice(0, 5) })}
                      className="h-full min-w-0 flex-1 bg-transparent text-right text-[17px] font-semibold tabular-nums focus:outline-none"
                    />
                  </label>
                </div>
              )}
              <label>
                <span className={ui.label}>Observaciones (opcional)</span>
                <span className={cn(ui.field, "flex h-14 items-center px-4")}>
                  <input
                    value={d.observations}
                    onChange={(e) => change({ observations: e.target.value })}
                    maxLength={500}
                    autoComplete="off"
                    enterKeyHint="done"
                    placeholder="Ej. limpieza profunda, envase nuevo"
                    className="h-full w-full bg-transparent text-[17px] placeholder:text-ink-3/70 focus:outline-none"
                  />
                </span>
              </label>
            </div>
            <p className="text-[13px] text-ink-3">Registra: {data.userName}</p>
          </div>
        )}
      </div>

      {adding === "chemical" && (
        <ChemicalDialog
          open
          onClose={() => setAdding(null)}
          moduleId={data.moduleId}
          onSaved={(c) => {
            toast.success(`${c.name}: en la lista`);
            setAdding(null);
            change({ chemicalId: c.id, amount: "", scale: "base" });
            router.refresh();
          }}
        />
      )}
      {adding === "worker" && (
        <WorkerNameDialog
          open
          onClose={() => setAdding(null)}
          moduleId={data.moduleId}
          onSaved={(w) => {
            setNewWorkers((prev) => [...prev, w]);
            setAdding(null);
            change({ workerId: w.id });
          }}
        />
      )}
      {adding === "area" && (
        <AreaDialog
          open
          onClose={() => setAdding(null)}
          moduleId={data.moduleId}
          onSaved={(a) => {
            setNewAreas((prev) => [...prev, a]);
            setAdding(null);
            change({ areaId: a.id });
          }}
        />
      )}

      {/* Barra fija de lado a lado: Anterior · estado · Siguiente / Guardar */}
      <div className="material chrome fixed inset-x-0 bottom-0 z-30 shadow-[0_-1px_0_rgb(0_0_0/0.07),inset_0_1px_0_rgb(255_255_255/0.7)] motion-reduce:transition-none pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:left-[17rem] lg:transition-[left] lg:duration-200 lg:group-data-[collapsed]/shell:left-[4.75rem]">
        <div className="px-5 py-3 sm:px-8 lg:px-10 xl:px-14">
          <div className="mx-auto flex w-full max-w-4xl items-center gap-2 sm:gap-3">
            <Button size="lg" variant="secondary" onClick={() => go(d.step - 1)} disabled={d.step === 0 || saving} className="min-w-14 sm:min-w-36">
              <ChevronLeft /> <span className="hidden sm:inline">Anterior</span>
            </Button>
            <p className="line-clamp-3 min-w-0 flex-1 text-center text-[13px] leading-tight sm:text-[15px]" aria-live="polite">
              <span className={cn("font-medium", why ? "text-ink" : "text-ink-2")}>{why ?? `Paso ${d.step + 1} de ${STEPS.length}`}</span>
            </p>
            {isLast ? (
              <Button size="lg" variant="brand" onClick={submit} loading={saving} disabled={!!why} className="max-sm:px-4 sm:min-w-44">
                <CircleCheckBig />
                <span>
                  Guardar<span className="max-sm:hidden"> {MOVEMENT_TYPES[d.type].label.toLowerCase()}</span>
                </span>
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

// ───────────────────────── Paso 1 ─────────────────────────

const TYPE_OPTIONS = [
  { value: "SALIDA", title: "Salida", subtitle: "Se usó químico", icon: <ArrowUpFromLine /> },
  { value: "ENTRADA", title: "Entrada", subtitle: "Llegó o se rellenó", icon: <ArrowDownToLine /> },
] as const;

function ChemicalStep({
  type,
  onType,
  chemicals,
  selectedId,
  onPick,
  onAdd,
}: {
  type: Draft["type"];
  onType: (t: Draft["type"]) => void;
  chemicals: WizardChemical[];
  selectedId: string;
  onPick: (c: WizardChemical) => void;
  onAdd: () => void;
}) {
  const [query, setQuery] = useState("");
  const q = normalize(useDeferredValue(query).trim());
  const shown = chemicals.filter((c) => !q || normalize(`${c.name} ${c.brand ?? ""}`).includes(q));
  return (
    <div className="grid gap-4">
      <div role="radiogroup" aria-label="Tipo de movimiento" className="grid grid-cols-2 gap-3">
        {TYPE_OPTIONS.map((o) => {
          const on = type === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onType(o.value)}
              className={cn("pressable flex min-h-[4.5rem] items-center gap-3.5 rounded-2xl px-4 py-3 text-left", on ? ui.selected : ui.raised)}
            >
              <span
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-xl max-[420px]:hidden [&_svg]:size-[22px]",
                  on ? "bg-brand-500 text-white" : "bg-ink/[0.05] text-ink-2",
                )}
              >
                {o.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] leading-tight font-semibold">{o.title}</span>
                <span className="mt-0.5 block text-[14px] text-ink-3">{o.subtitle}</span>
              </span>
              <Dot on={on} />
            </button>
          );
        })}
      </div>

      <div className="flex gap-3">
        <SearchBar value={query} onChange={setQuery} placeholder="Buscar químico" aria-label="Buscar químico" className="min-w-0 flex-1" />
        <Button variant="secondary" onClick={onAdd} className="h-12" aria-label="Agregar químico">
          <Plus /> <span className="max-sm:hidden">Agregar químico</span>
        </Button>
      </div>

      {shown.length === 0 ? (
        <Card>
          <EmptyState icon={<FlaskConical />} title={q ? "Sin resultados" : "Aún no hay químicos"}>
            {q ? "Prueba con otro nombre o agrégalo a la lista." : "Agrega el primero con el botón de arriba."}
          </EmptyState>
        </Card>
      ) : (
        <ul role="radiogroup" aria-label="Químico" className="grid gap-2.5 sm:grid-cols-2">
          {shown.map((c) => {
            const on = c.id === selectedId;
            const empty = c.balance <= 0;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onPick(c)}
                  className={cn("pressable flex h-full min-h-16 w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left", on ? ui.selected : ui.raised)}
                >
                  <Dot on={on} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-snug font-semibold">{c.name}</span>
                    {c.brand && <span className="block truncate text-[13px] text-ink-3">{c.brand}</span>}
                  </span>
                  {empty ? <Badge tone="red">Agotado</Badge> : <span className="shrink-0 font-semibold tabular-nums">{formatAmount(c.balance, c.measure)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Dot({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-full", on ? "bg-brand-500 text-white" : "bg-surface ring-2 ring-ink/20 ring-inset")}>
      {on && <Check className="size-4" strokeWidth={3} />}
    </span>
  );
}

// ───────────────────────── Piezas ─────────────────────────

/** Lo elegido hasta ahora, con las advertencias de seguridad del químico. */
function ChemicalBanner({ chemical, type, quantity }: { chemical: WizardChemical; type: Draft["type"]; quantity?: number | null }) {
  const hazard = [chemical.physicalHazard, chemical.hazardCodes].filter(Boolean).join(" · ");
  return (
    <div className={ui.group}>
      <div className="flex items-center gap-3.5 px-4 py-3">
        <FlaskConical className="size-6 shrink-0 text-brand-600" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-ink-3">{MOVEMENT_TYPES[type].label}</div>
          <div className="text-lg leading-tight font-semibold">{chemical.name}</div>
        </div>
        {!!quantity && <div className="num-display shrink-0 text-2xl font-bold">{formatAmount(quantity, chemical.measure)}</div>}
      </div>
      {/* El aviso se lee al medir (paso 2); en el último paso no se repite, para que todo quepa. */}
      {!quantity && (hazard || chemical.incompatibility) && (
        <div className="flex items-start gap-2 border-t border-amber-200 bg-amber-50 px-4 py-2.5 text-[14px] text-amber-900">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <p>
            {hazard}
            {hazard && chemical.incompatibility && <br />}
            {chemical.incompatibility && (
              <>
                <strong>No mezclar con:</strong> {chemical.incompatibility}
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}

/** Hasta 6 opciones: botones a la vista. Más: lista con búsqueda. Siempre con alta al momento. */
function PickField({
  label,
  value,
  onChange,
  items,
  placeholder,
  addLabel,
  onAdd,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  items: Item[];
  placeholder: string;
  addLabel: string;
  onAdd: () => void;
}): ReactNode {
  const few = items.length <= 6;
  const addButton = (
    <Button variant="secondary" onClick={onAdd} className={few ? "h-12" : "h-14 px-4"} aria-label={addLabel}>
      <Plus /> {few && addLabel}
    </Button>
  );
  return (
    <section className="min-w-0">
      <span className={ui.label}>{label}</span>
      {few ? (
        <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2.5">
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              role="radio"
              aria-checked={it.id === value}
              onClick={() => onChange(it.id)}
              className={cn("pressable min-h-12 max-w-full rounded-xl px-4 py-2 text-left font-medium break-words", it.id === value ? ui.selected : ui.raised)}
            >
              {it.name}
            </button>
          ))}
          {addButton}
        </div>
      ) : (
        <div className="flex gap-2">
          <SearchSelect
            label={label}
            value={value}
            onChange={onChange}
            options={items.map((it) => ({ value: it.id, label: it.name }))}
            placeholder={placeholder}
            className="h-14 min-w-0 flex-1"
          />
          {addButton}
        </div>
      )}
    </section>
  );
}
