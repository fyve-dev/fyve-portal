"use client";

import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, ClipboardList, Clock, FlaskConical, Scale, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState, useTransition, type ReactNode } from "react";
import {
  chemFiltersToSearch,
  EMPTY_CHEM_FILTERS,
  formatAmount,
  MOVEMENT_TYPES,
  type ChemFilters,
  type MeasureKey,
  type MovementTypeKey,
} from "@/lib/chemicals";
import { formatISODate } from "@/lib/entries";
import { cn, normalize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchBar } from "@/components/ui/search-bar";
import { SearchSelect, type SearchOption } from "@/components/ui/search-select";
import { SegmentedControl } from "@/components/ui/segmented";
import { Spinner } from "@/components/ui/spinner";
import { AdjustDialog } from "./adjust-dialog";

export type StockCard = {
  id: string;
  name: string;
  brand: string | null;
  measure: MeasureKey;
  balance: number;
  /** "8 dic 2026, 10:30" del último movimiento. */
  last: string | null;
  active: boolean;
};

export type MovementRow = {
  id: string;
  folio: number;
  type: MovementTypeKey;
  date: string;
  time: string;
  chemicalName: string;
  measure: MeasureKey;
  quantity: number;
  /** Cambio en el saldo (solo ajustes). */
  diff: number | null;
  /** Saldo después del movimiento; null si está anulado. */
  after: number | null;
  area: string | null;
  worker: string | null;
  recordedBy: string;
  observations: string | null;
  voided: boolean;
};

export type ChemFilterOptions = { chemicals: SearchOption[]; workers: SearchOption[]; areas: SearchOption[] };

export const TYPE_STYLE: Record<MovementTypeKey, { icon: typeof Scale; box: string }> = {
  ENTRADA: { icon: ArrowDownToLine, box: "bg-brand-50 text-brand-700" },
  SALIDA: { icon: ArrowUpFromLine, box: "bg-sky-50 text-sky-700" },
  AJUSTE: { icon: Scale, box: "bg-amber-50 text-amber-700" },
};

export function ChemView({
  moduleId,
  base,
  canAdjust,
  stock,
  rows,
  total,
  filters,
  options,
  today,
}: {
  moduleId: string;
  base: string;
  canAdjust: boolean;
  stock: StockCard[];
  rows: MovementRow[];
  total: number;
  filters: ChemFilters;
  options: ChemFilterOptions;
  today: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  // Mientras carga un cambio se ven los filtros pedidos, y el siguiente toque parte de ellos.
  const [requested, setRequested] = useState<ChemFilters | null>(null);
  const f = pending && requested ? requested : filters;
  const apply = (patch: Partial<ChemFilters>) => {
    const next = { ...f, ...patch };
    setRequested(next);
    const qs = chemFiltersToSearch(next);
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
  };

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <SegmentedControl
          aria-label="Vista"
          size="lg"
          className="max-w-full"
          value={f.view}
          onChange={(view) => apply({ view })}
          options={[
            { value: "stock", label: "Inventario", icon: <FlaskConical /> },
            { value: "log", label: "Movimientos", icon: <ClipboardList /> },
          ]}
        />
        {pending && <Spinner className="size-5 shrink-0 text-ink-3" />}
      </div>
      <div className={cn("transition-opacity", pending && "opacity-60")}>
        {filters.view === "stock" ? (
          <Stock moduleId={moduleId} base={base} items={stock} canAdjust={canAdjust} />
        ) : (
          <Log base={base} rows={rows} total={total} f={f} apply={apply} options={options} today={today} />
        )}
      </div>
    </>
  );
}

// ───────────────────────── Inventario ─────────────────────────

function Stock({ moduleId, base, items, canAdjust }: { moduleId: string; base: string; items: StockCard[]; canAdjust: boolean }) {
  const [query, setQuery] = useState("");
  const q = normalize(useDeferredValue(query).trim());
  const [adjusting, setAdjusting] = useState<StockCard | null>(null);
  const shown = items.filter((c) => !q || normalize(`${c.name} ${c.brand ?? ""}`).includes(q));

  if (items.length === 0)
    return (
      <Card>
        <EmptyState icon={<FlaskConical />} title="Aún no hay químicos">
          Agrégalos en «Catálogos» y registra una entrada con lo que tienes en existencia.
        </EmptyState>
      </Card>
    );

  return (
    <>
      <SearchBar value={query} onChange={setQuery} placeholder="Buscar químico" aria-label="Buscar químico" className="mb-4" />
      {shown.length === 0 && (
        <Card>
          <EmptyState title="Sin resultados">Prueba con otro nombre o marca.</EmptyState>
        </Card>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((c) => (
          <li key={c.id}>
            <Card className="flex h-full flex-col p-4 sm:p-5">
              <Link href={`${base}?${chemFiltersToSearch({ ...EMPTY_CHEM_FILTERS, view: "log", chemical: c.id })}`} className="pressable flex-1 rounded-xl">
                <span className="flex items-start gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-snug font-semibold">{c.name}</span>
                    {c.brand && <span className="block truncate text-[13px] text-ink-3">{c.brand}</span>}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-3" />
                </span>
                <span className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={cn("num-display text-[32px] leading-none font-bold", c.balance <= 0 && (c.last ? "text-red-700" : "text-ink-3"))}>{formatAmount(c.balance, c.measure)}</span>
                  {c.balance <= 0 && <Badge tone={c.last ? "red" : "neutral"}>{c.last ? "Agotado" : "Sin entradas"}</Badge>}
                  {!c.active && <Badge>De baja</Badge>}
                </span>
                <span className="mt-2 flex items-center gap-1.5 text-[13px] text-ink-3 tabular-nums">
                  <Clock className="size-4 shrink-0" /> {c.last ? `Último: ${c.last}` : "Sin movimientos"}
                </span>
              </Link>
              {canAdjust && (
                <Button variant="secondary" className="mt-4" onClick={() => setAdjusting(c)}>
                  <Scale /> Ajustar por conteo
                </Button>
              )}
            </Card>
          </li>
        ))}
      </ul>
      {adjusting && <AdjustDialog moduleId={moduleId} chemical={adjusting} onClose={() => setAdjusting(null)} />}
    </>
  );
}

// ───────────────────────── Movimientos (la hoja del papel) ─────────────────────────

const COLS = "md:grid-cols-[6rem_minmax(0,1.7fr)_minmax(0,0.9fr)_6.5rem_minmax(0,1.1fr)_1.25rem]";
const activeRing = "ring-2 ring-brand-500/70 bg-brand-50/40";

function Log({
  base,
  rows,
  total,
  f,
  apply,
  options,
  today,
}: {
  base: string;
  rows: MovementRow[];
  total: number;
  f: ChemFilters;
  apply: (patch: Partial<ChemFilters>) => void;
  options: ChemFilterOptions;
  today: string;
}) {
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const shown = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return rows;
    return rows.filter((r) =>
      normalize(`${r.chemicalName} ${r.area ?? ""} ${r.worker ?? ""} ${r.recordedBy} ${r.observations ?? ""} #${r.folio}`).includes(nq),
    );
  }, [rows, q]);
  const truncated = total > rows.length;
  const active =
    (f.from || f.to ? 1 : 0) + [f.chemical, f.worker, f.area, query.trim()].filter(Boolean).length + (f.type !== "all" ? 1 : 0) + (f.status !== "ok" ? 1 : 0);
  const clear = () => {
    setQuery("");
    apply({ ...EMPTY_CHEM_FILTERS, view: "log" });
  };
  // En teléfono los filtros se guardan tras un botón: lo primero son los movimientos.
  const [open, setOpen] = useState(false);
  const select = (key: "chemical" | "worker" | "area", label: string, all: string, opts: SearchOption[]) => (
    <FilterField label={label}>
      <SearchSelect
        label={label}
        value={f[key]}
        onChange={(v) => apply({ [key]: v })}
        options={[{ value: "", label: all }, ...opts]}
        className={cn(f[key] && activeRing)}
      />
    </FilterField>
  );

  return (
    <>
      <Card className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBar
            value={query}
            onChange={setQuery}
            placeholder="Buscar químico, persona, área o folio"
            aria-label="Buscar movimientos"
            className="min-w-[min(100%,18rem)] flex-1"
          />
          <Button variant="secondary" className="md:hidden" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <SlidersHorizontal /> {open ? "Ocultar filtros" : "Filtros"}
          </Button>
          {active > 0 && (
            <Button variant="secondary" onClick={clear}>
              <X /> Limpiar filtros <span className="tabular-nums">({active})</span>
            </Button>
          )}
        </div>
        <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", !open && "max-md:hidden")}>
          <FilterField label="Desde">
            <DatePicker
              compact
              label="Desde"
              placeholder="Cualquier fecha"
              value={f.from}
              max={today}
              onChange={(v) => apply({ from: v, to: f.to && f.to < v ? v : f.to })}
              onClear={() => apply({ from: "" })}
            />
          </FilterField>
          <FilterField label="Hasta">
            <DatePicker
              compact
              label="Hasta"
              placeholder="Cualquier fecha"
              value={f.to}
              min={f.from || undefined}
              max={today}
              onChange={(v) => apply({ to: v })}
              onClear={() => apply({ to: "" })}
            />
          </FilterField>
          {select("chemical", "Químico", "Todos los químicos", options.chemicals)}
          {select("worker", "Quién lo hizo", "Todas las personas", options.workers)}
          {select("area", "Área de uso", "Todas las áreas", options.areas)}
        </div>
        <div className={cn("flex flex-wrap items-end gap-3", !open && "max-md:hidden")}>
          <FilterField label="Movimiento" className="max-w-full grid-cols-1">
            <SegmentedControl
              aria-label="Movimiento"
              className="max-w-full justify-self-start max-sm:[&_button]:px-2 max-sm:[&_button]:text-[15px]"
              value={f.type}
              onChange={(type) => apply({ type })}
              options={[
                { value: "all", label: "Todos" },
                ...(Object.keys(MOVEMENT_TYPES) as MovementTypeKey[]).map((k) => ({ value: k, label: MOVEMENT_TYPES[k].plural })),
              ]}
            />
          </FilterField>
          <FilterField label="Estado">
            <SegmentedControl
              aria-label="Estado"
              value={f.status}
              onChange={(status) => apply({ status })}
              options={[
                { value: "ok", label: "Vigentes" },
                { value: "void", label: "Anulados" },
              ]}
            />
          </FilterField>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState icon={<ClipboardList />} title={active > 0 ? "Sin movimientos con estos filtros" : "Aún no hay movimientos"}>
            {q && truncated
              ? "La búsqueda solo revisa los movimientos más recientes. Elige fechas o un químico para buscar más atrás."
              : active > 0
                ? "Cambia o quita algún filtro."
                : "Empieza con una entrada por cada químico que tienes en existencia."}
          </EmptyState>
        ) : (
          <>
            {/* Mismas columnas que la hoja FCAL-27 */}
            <div aria-hidden className={cn("hidden gap-4 border-b border-line bg-canvas px-5 py-2.5 text-[13px] font-semibold text-ink-2 md:grid", COLS)}>
              <span>Fecha y hora</span>
              <span>Químico</span>
              <span>Área de uso</span>
              <span className="text-right">Cantidad</span>
              <span>Quién lo hizo</span>
              <span />
            </div>
            <ul className="divide-y divide-line">
              {shown.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`${base}/${r.id}`}
                    className={cn(
                      "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 transition-colors hover:bg-canvas/70 active:bg-canvas sm:px-5",
                      COLS,
                    )}
                  >
                    <span className="text-[15px] tabular-nums max-md:order-3 max-md:col-span-2 max-md:text-ink-3">
                      <span className="md:block">{formatISODate(r.date)}</span>
                      <span className="md:hidden"> · </span>
                      <span className="text-ink-3">{r.time}</span>
                    </span>
                    <span className="flex min-w-0 items-center gap-3">
                      <TypeIcon type={r.type} />
                      <span className="min-w-0">
                        <span className={cn("block leading-snug font-semibold", r.voided && "text-ink-3 line-through")}>{r.chemicalName}</span>
                        <span className="block text-[13px] text-ink-3 tabular-nums">
                          {MOVEMENT_TYPES[r.type].label} #{r.folio}
                          {r.voided && " · Anulado"}
                        </span>
                      </span>
                    </span>
                    <span className={cn("text-[15px] break-words max-md:order-4 max-md:col-span-2", !r.area && "text-ink-3 max-md:hidden")}>{r.area ?? "—"}</span>
                    <span className="text-right tabular-nums">
                      <span
                        className={cn(
                          "block font-semibold",
                          r.voided ? "text-ink-3 line-through" : r.type === "ENTRADA" ? "text-brand-700" : r.type === "AJUSTE" && "text-amber-700",
                        )}
                      >
                        {signedAmount(r)}
                      </span>
                      {r.after !== null && <span className="block text-[13px] text-ink-3">quedan {formatAmount(r.after, r.measure)}</span>}
                    </span>
                    <span className="min-w-0 text-[15px] max-md:order-5 max-md:col-span-2">
                      <span className="block break-words">{r.worker ?? "Conteo físico"}</span>
                      <span className="block truncate text-[13px] text-ink-3">Registró {r.recordedBy}</span>
                    </span>
                    <ChevronRight className="size-5 text-ink-3 max-md:hidden" />
                    {r.observations && (
                      <span className="order-6 col-span-2 text-[13px] text-ink-2 md:col-span-6 md:pl-28">
                        <span className="line-clamp-2">
                          <span className="font-medium">Obs.:</span> {r.observations}
                        </span>
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <p className="mt-3 text-center text-[15px] text-ink-3 tabular-nums">
        {q.trim()
          ? `${shown.length} de ${rows.length} movimientos coinciden con “${q.trim()}”`
          : truncated
            ? `Mostrando los ${rows.length} más recientes de ${total}. Usa los filtros para ver los demás.`
            : `${total} ${total === 1 ? "movimiento" : "movimientos"}`}
      </p>
    </>
  );
}

/** "+1.5 L" entrada, "−200 ml" salida, "±diferencia" ajuste. */
export function signedAmount(m: Pick<MovementRow, "type" | "quantity" | "diff" | "measure">) {
  const n = m.type === "AJUSTE" ? (m.diff ?? 0) : m.type === "ENTRADA" ? m.quantity : -m.quantity;
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatAmount(Math.abs(n), m.measure)}`;
}

export function TypeIcon({ type, className }: { type: MovementTypeKey; className?: string }) {
  const { icon: Icon, box } = TYPE_STYLE[type];
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", box, className)}>
      <Icon className="size-5" />
    </span>
  );
}

function FilterField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid min-w-0 grid-cols-1 gap-1.5", className)}>
      <span className="px-1 text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
    </div>
  );
}
