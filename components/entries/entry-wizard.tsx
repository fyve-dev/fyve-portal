"use client";

import {
  Boxes,
  Calculator,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheckBig,
  ClipboardList,
  FileText,
  History,
  PackagePlus,
  Plus,
  Tag,
  Truck,
  TriangleAlert,
  User,
} from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createEntry, type CreatedEntry } from "@/lib/entries-actions";
import {
  buildLot,
  describeLot,
  CHECK_KEYS,
  computeTotal,
  entryNumbersSchema,
  isRealISO,
  DOC_TYPES,
  formatFolio,
  formatISODate,
  formatMoney,
  formatQty,
  LINES,
  UNITS,
  type CheckKey,
  type DocTypeKey,
  type EntryLineKey,
  type UnitKey,
  quantityDecimals,
} from "@/lib/entries";
import { cn } from "@/lib/utils";
import { recoverEntryDraft } from "@/lib/entry-draft";
import { Button, ButtonLink } from "@/components/ui/button";
import { BackLink, Card } from "@/components/ui/card";
import {
  DocumentStep,
  ProductBanner,
  ProductStep,
  QualityStep,
  QuantityStep,
  SummaryGroup,
  SummaryRow,
  SupplierStep,
} from "./entry-steps";

export type WizardProduct = {
  id: string;
  code: string;
  name: string;
  photoUrl: string | null;
  updatedAt: string;
};
export type WizardSupplier = { id: string; code: string; name: string };
export type WizardData = {
  moduleId: string;
  moduleSlug: string;
  userId: string;
  userName: string;
  today: string;
  lastLine: EntryLineKey;
  products: WizardProduct[];
  suppliers: WizardSupplier[];
  frequentProductIds: string[];
  /** productId → proveedores que lo han surtido, del más frecuente al menos. */
  productSuppliers: Record<string, string[]>;
  /** "productId|supplierId" → última unidad y precio. */
  lastByPair: Record<string, { unit: UnitKey; unitPrice: string }>;
  lastUnitByProduct: Record<string, UnitKey>;
};

type Draft = {
  step: number;
  line: EntryLineKey;
  date: string;
  docType: DocTypeKey | "";
  docNumber: string;
  productId: string;
  supplierId: string;
  unit: UnitKey | "";
  quantity: string;
  unitPrice: string;
  /** null = aún sin responder; true = cumple; false = no cumple. */
  checks: Record<CheckKey, boolean | null>;
  observations: string;
};

const STEPS = [
  "Documento",
  "Producto",
  "Proveedor",
  "Cantidad",
  "Calidad",
  "Resumen",
] as const;
const NO_CHECKS = Object.fromEntries(
  CHECK_KEYS.map((k) => [k, null]),
) as Record<CheckKey, boolean | null>;
const ALL_CHECKS = Object.fromEntries(
  CHECK_KEYS.map((k) => [k, true]),
) as Record<CheckKey, boolean>;
const DRAFT_TTL = 12 * 60 * 60 * 1000; // una captura a medias se ofrece durante 12 h

function emptyDraft(data: WizardData): Draft {
  return {
    step: 0,
    line: data.lastLine,
    date: data.today,
    docType: "",
    docNumber: "",
    productId: "",
    supplierId: "",
    unit: "",
    quantity: "",
    unitPrice: "",
    checks: NO_CHECKS,
    observations: "",
  };
}

const noopSubscribe = () => () => {};

/** Borrador guardado en este iPad, o null si no hay o ya caducó. */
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

export function EntryWizard({ data }: { data: WizardData }) {
  const router = useRouter();
  const storageKey = `fyve:entrada:${data.userId}`;
  const [d, setD] = useState<Draft>(() => emptyDraft(data));
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<
    (CreatedEntry & { snapshot: Draft }) | null
  >(null);
  const [draftDismissed, setDraftDismissed] = useState(false);
  // Dirección del último cambio de paso: el contenido entra desde ese lado.
  const [prevStep, setPrevStep] = useState(d.step);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  if (d.step !== prevStep) {
    setDir(d.step > prevStep ? "forward" : "back");
    setPrevStep(d.step);
  }

  const productsById = useMemo(
    () => new Map(data.products.map((p) => [p.id, p])),
    [data.products],
  );
  const suppliersById = useMemo(
    () => new Map(data.suppliers.map((s) => [s.id, s])),
    [data.suppliers],
  );
  const product = productsById.get(d.productId);
  const supplier = suppliersById.get(d.supplierId);

  // Captura a medias guardada en este iPad (sobrevive a una recarga accidental).
  const storedRaw = useSyncExternalStore(
    noopSubscribe,
    () => readStoredDraft(storageKey),
    () => null,
  );
  const stored = useMemo(() => {
    if (!storedRaw) return null;
    try {
      const { draft } = JSON.parse(storedRaw) as { draft: Draft };
      return draft.step === 0 ? null : draft;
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
      // La captura sigue funcionando si el dispositivo bloquea el almacenamiento.
    }
  }, [d, touched, result, storageKey]);

  // Cada paso empieza arriba.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [d.step, result]);

  const update = (patch: Partial<Draft>) => {
    setTouched(true);
    setD((prev) => ({ ...prev, ...patch }));
  };
  const goTo = (step: number) => {
    toast.dismiss(); // un aviso de un paso no debe quedarse en el siguiente
    update({ step });
  };

  const total = computeTotal(d.quantity || "0", d.unitPrice || "0");
  const allOk = CHECK_KEYS.every((k) => d.checks[k] === true);
  const anyFail = CHECK_KEYS.some((k) => d.checks[k] === false);
  const lastPair =
    d.productId && d.supplierId
      ? data.lastByPair[`${d.productId}|${d.supplierId}`]
      : undefined;

  /** ¿Se puede avanzar desde el paso actual? Devuelve el motivo si no. */
  const blocker = (step: number): string | null => {
    switch (step) {
      case 0:
        if (!isRealISO(d.date)) return "Elige una fecha válida";
        if (d.date > data.today) return "La fecha no puede ser futura";
        if (!d.docType) return "Elige remisión o factura";
        if (!d.docNumber.trim()) return "Escribe el número del documento";
        return null;
      case 1:
        return product ? null : "Elige un producto";
      case 2:
        return supplier ? null : "Elige un proveedor";
      case 3: {
        const check = entryNumbersSchema.safeParse(d);
        return check.success ? null : check.error.issues[0].message;
      }
      case 4:
        if (CHECK_KEYS.some((k) => d.checks[k] == null))
          return "Responde cada punto o toca «Todo está correcto»";
        if (anyFail && !d.observations.trim()) return "Describe qué no cumplió";
        return null;
      default:
        return null;
    }
  };

  const next = () => {
    const why = blocker(d.step);
    if (why) {
      toast.error(why);
      return;
    }
    goTo(Math.min(d.step + 1, STEPS.length - 1));
  };

  const pickProduct = (id: string) => {
    const lastUnit = data.lastUnitByProduct[id];
    const changed = id !== d.productId;
    toast.dismiss();
    update({
      productId: id,
      step: 2,
      ...(changed ? { unit: lastUnit ?? "", quantity: "", unitPrice: "" } : {}),
    });
  };

  const pickSupplier = (id: string) => {
    const pair = data.lastByPair[`${d.productId}|${id}`];
    toast.dismiss();
    update({
      supplierId: id,
      step: 3,
      ...(pair && !d.unit ? { unit: pair.unit } : {}),
    });
  };

  const submit = async () => {
    for (let s = 0; s < 5; s++) {
      const why = blocker(s);
      if (why) {
        goTo(s);
        toast.error(why);
        return;
      }
    }
    setSaving(true);
    try {
      const res = await createEntry({
        moduleId: data.moduleId,
        line: d.line,
        date: d.date,
        docType: d.docType as DocTypeKey,
        docNumber: d.docNumber,
        productId: d.productId,
        supplierId: d.supplierId,
        unit: d.unit as UnitKey,
        quantity: d.quantity,
        unitPrice: d.unitPrice,
        ...(Object.fromEntries(CHECK_KEYS.map((k) => [k, d.checks[k] === true])) as Record<CheckKey, boolean>),
        observations: allOk ? "" : d.observations,
      });
      if (!res.ok || !res.data) {
        toast.error(res.ok ? "No se pudo registrar" : res.error);
        return;
      }
      try { sessionStorage.removeItem(storageKey); } catch { /* El registro ya se guardó. */ }
      setResult({ ...res.data, snapshot: d });
      router.refresh(); // frecuentes y proveedores por producto incluyen esta entrada
    } catch {
      toast.error("No se pudo conectar para registrar la entrada. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  /** Otro producto del mismo documento: conserva fecha, documento y proveedor. */
  const sameDocument = () => {
    const s = result!.snapshot;
    setResult(null);
    setTouched(true);
    setD({
      ...emptyDraft(data),
      line: s.line,
      date: s.date,
      docType: s.docType,
      docNumber: s.docNumber,
      supplierId: s.supplierId,
      step: 1,
    });
  };

  const fresh = () => {
    setResult(null);
    setTouched(false);
    setD(emptyDraft(data));
  };

  const listHref = `/m/${data.moduleSlug}/entradas`;

  // ───────────── Pantalla de éxito ─────────────
  if (result) {
    const s = result.snapshot;
    const p = productsById.get(s.productId);
    return (
      <div className="appear mx-auto grid max-w-xl gap-6 py-6 text-center">
        {/* La confirmación dice lo que pasó: guardada y conforme (verde) o guardada como no conforme (advertencia). */}
        <div
          className={cn(
            "mx-auto grid size-20 place-items-center rounded-full text-white",
            result.conforming ? "bg-brand-500" : "bg-red-600",
          )}
        >
          {result.conforming ? <CircleCheckBig className="size-11" /> : <TriangleAlert className="size-10" />}
        </div>
        <div>
          <h1>{result.conforming ? "Entrada registrada" : "Registrada como no conforme"}</h1>
          <p className="mt-1.5 text-ink-2">
            {p?.name} · {formatQty(Number(s.quantity))}{" "}
            {s.unit && UNITS[s.unit].short} ·{" "}
            {s.docType && DOC_TYPES[s.docType]} {s.docNumber}
          </p>
        </div>
        {!result.conforming && (
          <div className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 text-left text-red-800 ring-1 ring-red-200 sm:p-5">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" />
            <p>
              <strong>No conforme:</strong> se guardó con folio de no conformes y no entra al almacén.
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">{result.conforming ? "Folio" : "Folio no conforme"}</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">
              {formatFolio(result.formatCode, result.folio, result.conforming)}
            </div>
          </Card>
          <Card className="p-4 sm:p-5">
            <div className="text-[15px] text-ink-3">Lote</div>
            <div className="num-display mt-1 text-2xl font-bold">
              {result.lot}
            </div>
            <LotCaption lot={result.lot} className="mt-0.5" />
          </Card>
        </div>
        <div className="grid gap-3">
          <Button size="lg" variant="brand" onClick={sameDocument}>
            <Plus /> Agregar otro producto de esta{" "}
            {s.docType === "FACTURA" ? "factura" : "remisión"}
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button size="lg" variant="secondary" onClick={fresh}>
              <PackagePlus /> Nueva entrada
            </Button>
            <ButtonLink size="lg" variant="secondary" href={result.conforming ? listHref : `${listHref}?status=nc`}>
              <ClipboardList /> Ver registros
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  const isLast = d.step === STEPS.length - 1;
  /** Lo que falta en este paso (deshabilita "Siguiente" y se muestra en la barra). */
  const why = isLast ? null : blocker(d.step);

  return (
    // Mismo ancho para todos los pasos; la barra de acciones va fija abajo (fuera del flujo).
    <div className="mx-auto w-full max-w-4xl pb-[calc(3rem+env(safe-area-inset-bottom))]">
      {/* Encabezado compacto en una sola fila: regreso, paso actual y datos del documento. */}
      {/* Mientras se guarda no se puede cambiar nada: lo que se tocara ya no iría en el registro. */}
      <header inert={saving} className={cn("mb-4 transition-opacity", saving && "opacity-60")}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <BackLink href={listHref} className="mb-0">
            Entradas
          </BackLink>
          <div className="min-w-0 flex-1 border-l border-line pl-3">
            <div className="text-[13px] font-medium text-ink-3">
              {LINES[d.line].formatCode} · {LINES[d.line].label}
            </div>
            <h1 className="truncate text-[1.5rem] leading-tight">
              {d.step === 0 ? "Nueva entrada" : STEPS[d.step]}
            </h1>
          </div>
          {d.step > 0 && (
            <div className="text-[15px] text-ink-2 max-sm:w-full">
              {d.docType && DOC_TYPES[d.docType]}{" "}
              <strong className="text-ink">{d.docNumber}</strong> ·{" "}
              {formatISODate(d.date)}
            </div>
          )}
        </div>
        <ol className="mt-2 grid grid-cols-6 gap-1.5" aria-label="Pasos">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                // Solo se puede volver a pasos ya completados.
                disabled={i > d.step}
                onClick={() => goTo(i)}
                aria-current={i === d.step ? "step" : undefined}
                aria-label={`Paso ${i + 1}: ${label}`}
                className="group flex h-11 w-full flex-col justify-center gap-1 disabled:cursor-default"
              >
                <span
                  className={cn(
                    "h-1.5 rounded-full transition-colors",
                    i <= d.step ? "bg-brand-500" : "bg-ink/10",
                  )}
                />
                <span
                  className={cn(
                    "hidden truncate text-[13px] sm:block",
                    i === d.step ? "font-semibold text-ink" : "text-ink-3",
                  )}
                >
                  {label}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </header>

      {offerDraft && stored && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 sm:p-5">
          <History className="size-6 shrink-0 text-amber-700" />
          <p className="min-w-0 flex-1 text-amber-900">
            Tienes una entrada sin terminar
            {stored.productId && productsById.get(stored.productId)
              ? ` (${productsById.get(stored.productId)!.name})`
              : ""}
            .
          </p>
          <Button variant="secondary" onClick={() => {
            try { sessionStorage.removeItem(storageKey); } catch { /* Almacenamiento no disponible. */ }
            setDraftDismissed(true);
          }}>
            Descartar
          </Button>
          <Button
            variant="brand"
            onClick={() => {
              setTouched(true);
              const recovered = recoverEntryDraft({
                ...emptyDraft(data),
                ...stored,
                // Borradores anteriores guardaban "sin marcar" como false: sin observación, es "sin responder".
                checks: Object.fromEntries(
                  CHECK_KEYS.map((k) => [k, stored.checks?.[k] === false && !stored.observations ? null : (stored.checks?.[k] ?? null)]),
                ) as Record<CheckKey, boolean | null>,
              }, data);
              setD(recovered);
              if (stored.productId && !recovered.productId) toast.info("El producto del borrador ya no está disponible. Elige otro.");
              else if (stored.supplierId && !recovered.supplierId) toast.info("El proveedor del borrador ya no está disponible. Elige otro.");
            }}
          >
            Continuar
          </Button>
        </div>
      )}

      {/* key = paso: cada paso entra con su animación, desde el lado hacia el que se avanza. */}
      <div key={d.step} inert={saving} className={cn("transition-opacity", dir === "forward" ? "step-forward" : "step-back", saving && "opacity-60")}>
        {d.step === 0 && (
          <DocumentStep
            line={d.line}
            date={d.date}
            today={data.today}
            docType={d.docType}
            docNumber={d.docNumber}
            onLine={(line) => update({ line })}
            onDate={(date) => update({ date })}
            onDocType={(docType) => update({ docType })}
            onDocNumber={(docNumber) => update({ docNumber })}
            onEnter={next}
          />
        )}
        {d.step === 1 && (
          <ProductStep
            products={data.products}
            frequentIds={data.frequentProductIds}
            selectedId={d.productId}
            onPick={pickProduct}
          />
        )}
        {d.step === 2 && product && (
          <SupplierStep
            product={product}
            suppliers={data.suppliers}
            relatedIds={data.productSuppliers[product.id] ?? []}
            selectedId={d.supplierId}
            onPick={pickSupplier}
          />
        )}
        {d.step === 3 && product && (
          <QuantityStep
            product={product}
            unit={d.unit}
            quantity={d.quantity}
            unitPrice={d.unitPrice}
            lastPrice={lastPair?.unitPrice ?? null}
            // Al pasar de kilos a piezas/cajas…, se quitan los decimales.
            onUnit={(unit) =>
              update({
                unit,
                quantity:
                  quantityDecimals(unit) === 0
                    ? d.quantity.split(".")[0]
                    : d.quantity,
              })
            }
            onQuantity={(quantity) => update({ quantity })}
            onUnitPrice={(unitPrice) => update({ unitPrice })}
            onDone={next}
          />
        )}
        {d.step === 4 && product && (
          <QualityStep
            product={product}
            checks={d.checks}
            onAnswer={(k, ok) => update({ checks: { ...d.checks, [k]: ok } })}
            onAllOk={() => update({ checks: ALL_CHECKS, observations: "", step: 5 })}
            observations={d.observations}
            onObservations={(observations) => update({ observations })}
          />
        )}
        {d.step === 5 && product && supplier && (
          <div className="grid gap-6">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <ProductBanner product={product} />
              <div className="flex items-center justify-between gap-4 rounded-2xl bg-ink px-5 py-3 text-white sm:flex-col sm:items-stretch sm:justify-center sm:text-center">
                <span className="flex items-center gap-2 text-[14px] text-white/75 sm:justify-center">
                  <Boxes className="size-4" /> Lote (automático)
                </span>
                <span className="num-display text-[28px] leading-tight font-bold">
                  {buildLot(d.date, product.code)}
                </span>
                <LotCaption lot={buildLot(d.date, product.code)} className="text-white/75" />
              </div>
            </div>
            {!allOk && (
              <div className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 text-red-800 ring-1 ring-red-200 sm:p-5">
                <TriangleAlert className="mt-0.5 size-5 shrink-0" />
                <p>
                  <strong>No conforme.</strong> {d.observations}
                </p>
              </div>
            )}
            <div className="grid gap-5 md:grid-cols-2">
              <SummaryGroup title="Documento">
                <SummaryRow icon={<ClipboardList />} label="Formato">
                  {LINES[d.line].formatCode} · {LINES[d.line].label}
                </SummaryRow>
                <SummaryRow
                  icon={<FileText />}
                  label={d.docType ? DOC_TYPES[d.docType] : "Documento"}
                >
                  {d.docNumber}
                </SummaryRow>
                <SummaryRow icon={<CalendarDays />} label="Fecha">
                  {formatISODate(d.date, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </SummaryRow>
                <SummaryRow icon={<Truck />} label="Proveedor">
                  {supplier.name}
                </SummaryRow>
                <SummaryRow icon={<User />} label="Recibe">
                  {data.userName}
                </SummaryRow>
              </SummaryGroup>
              <SummaryGroup title="Recepción">
                <SummaryRow icon={<Boxes />} label="Cantidad">
                  {formatQty(Number(d.quantity))}{" "}
                  {d.unit && UNITS[d.unit].label.toLowerCase()}
                  {Number(d.quantity) === 1 ? "" : "s"}
                </SummaryRow>
                <SummaryRow icon={<Tag />} label="Precio unitario">
                  {formatMoney(Number(d.unitPrice))}
                </SummaryRow>
                <SummaryRow icon={<CircleCheckBig />} label="Calidad">
                  {allOk ? (
                    <span className="text-brand-700">Cumple</span>
                  ) : (
                    <span className="text-red-700">No conforme</span>
                  )}
                </SummaryRow>
                <SummaryRow icon={<Calculator />} label="Total" strong>
                  {formatMoney(total)}
                </SummaryRow>
              </SummaryGroup>
            </div>
          </div>
        )}
      </div>

      {/* Barra de herramientas fija, de lado a lado (como en iPadOS): Anterior · estado · Siguiente / Registrar */}
      <div className="material chrome fixed inset-x-0 bottom-0 z-30 shadow-[0_-1px_0_rgb(0_0_0/0.07),inset_0_1px_0_rgb(255_255_255/0.7)] motion-reduce:transition-none pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:left-[17rem] lg:transition-[left] lg:duration-200 lg:group-data-[collapsed]/shell:left-[4.75rem]">
        {/* Mismos márgenes que la página, para alinearse con el contenido */}
        <div className="px-5 py-3 sm:px-8 lg:px-10 xl:px-14">
          <div className="mx-auto flex w-full max-w-4xl items-center gap-3">
            <Button
              size="lg"
              variant="secondary"
              onClick={() => goTo(d.step - 1)}
              disabled={d.step === 0 || saving}
              className="min-w-14 sm:min-w-36"
            >
              <ChevronLeft /> <span className="hidden sm:inline">Anterior</span>
            </Button>
            <p
              className="min-w-0 flex-1 text-center text-[15px] leading-tight"
              aria-live="polite"
            >
              {why ? (
                <span className="font-medium text-ink">{why}</span>
              ) : (
                <span className="font-medium text-ink-2 tabular-nums">
                  Paso {d.step + 1} de {STEPS.length}
                </span>
              )}
            </p>
            {isLast ? (
              <Button
                size="lg"
                variant="brand"
                onClick={submit}
                loading={saving}
                className="min-w-44"
              >
                <CircleCheckBig /> Registrar entrada
              </Button>
            ) : (
              <Button
                size="lg"
                variant="brand"
                onClick={next}
                disabled={!!why}
                className="min-w-36"
              >
                Siguiente <ChevronRight />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Debajo del lote: qué es cada parte (código de producto · día juliano). */
function LotCaption({ lot, className }: { lot: string; className?: string }) {
  const text = describeLot(lot);
  return text ? <span className={cn("block text-[13px] text-ink-3 tabular-nums", className)}>{text}</span> : null;
}
