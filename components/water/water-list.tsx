"use client";

import { CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, List, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { formatISODate } from "@/lib/entries";
import { initials, inRange, longDate, monthDays, monthLabel, monthOf, shiftMonth } from "@/lib/temperatures";
import { cn, normalize } from "@/lib/utils";
import {
  CHLORINE_LEVELS,
  CHLORINE_LIMITS,
  EMPTY_WATER_FILTERS,
  formatPpm,
  formatRange,
  PH_LIMITS,
  WATER_STATUS,
  waterFiltersToSearch,
  type Range,
  type WaterFilters,
  type WaterStatusKey,
} from "@/lib/water";
import { DayBadge, FilterField, Legend } from "@/components/temperatures/temp-list";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { Spinner } from "@/components/ui/spinner";

export type WaterRow = {
  id: string;
  folio: number;
  date: string;
  recorder: string;
  chlorinePpm: number;
  chlorineOk: boolean;
  chlorineRange: Range;
  ph: number;
  phOk: boolean;
  phRange: Range;
  voided: boolean;
};

export function WaterList({
  base,
  rows,
  total,
  truncated,
  filters,
  month,
  today,
}: {
  base: string;
  rows: WaterRow[];
  total: number;
  truncated: boolean;
  filters: WaterFilters;
  /** "YYYY-MM" en la vista de mes; null en la lista. */
  month: string | null;
  today: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const [requested, setRequested] = useState<WaterFilters | null>(null);
  const f = pending && requested ? requested : filters;

  const apply = (patch: Partial<WaterFilters>) => {
    const next = { ...f, ...patch };
    setRequested(next);
    const qs = waterFiltersToSearch(next);
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
  };

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return rows;
    return rows.filter((r) =>
      normalize(
        `${r.recorder} #${r.folio} ${formatPpm(r.chlorinePpm)} ph ${r.ph} ${formatISODate(r.date, { weekday: "long", day: "numeric", month: "long" })}`,
      ).includes(nq),
    );
  }, [rows, q]);

  const anything = !!(f.from || f.to || f.status !== "all" || query.trim());

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SegmentedControl
          aria-label="Vista"
          value={f.view}
          onChange={(view) => apply({ view })}
          options={[
            { value: "list", label: "Registros", icon: <List /> },
            { value: "month", label: "Mes", icon: <CalendarDays /> },
          ]}
        />
        {pending && <Spinner className="size-5 text-ink-3" />}
      </div>

      {month ? (
        <MonthView base={base} month={month} rows={rows} today={today} onMonth={(m) => apply({ month: m })} pending={pending} />
      ) : (
        <>
          <Card className="mb-4 grid gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBar
                value={query}
                onChange={setQuery}
                placeholder="Buscar quién registró, valor o folio"
                aria-label="Buscar revisiones"
                className="min-w-[min(100%,18rem)] flex-1"
              />
              {anything && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    apply({ ...EMPTY_WATER_FILTERS, view: f.view });
                  }}
                >
                  <X /> Limpiar filtros
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <FilterField label="Desde" className="w-full sm:w-56">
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
              <FilterField label="Hasta" className="w-full sm:w-56">
                <DatePicker
                  compact
                  label="Hasta"
                  placeholder={f.from ? "Mismo día" : "Cualquier fecha"}
                  value={f.to}
                  min={f.from || undefined}
                  max={today}
                  onChange={(v) => apply({ to: v, from: f.from && f.from > v ? v : f.from })}
                  onClear={() => apply({ to: "" })}
                />
              </FilterField>
              <FilterField label="Estado" className="w-full sm:w-[25rem]">
                <SegmentedControl
                  fullWidth
                  aria-label="Estado"
                  value={f.status}
                  onChange={(status) => apply({ status })}
                  options={(Object.keys(WATER_STATUS) as WaterStatusKey[]).map((k) => ({ value: k, label: WATER_STATUS[k] }))}
                />
              </FilterField>
            </div>
          </Card>

          <Card className={cn("overflow-hidden transition-opacity", pending && "opacity-60")}>
            {filtered.length === 0 ? (
              <EmptyState icon={<ClipboardList />} title={anything ? "Sin revisiones con estos filtros" : "Aún no hay revisiones"}>
                {anything ? "Cambia o quita algún filtro para ver más registros." : "Cuando se registre la primera revisión del agua aparecerá aquí."}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {filtered.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`${base}/${r.id}`}
                      className="flex min-h-20 items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-canvas/70 active:bg-canvas sm:px-5"
                    >
                      <DayBadge iso={r.date} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={cn("font-semibold tabular-nums", r.voided && "text-ink-3 line-through")}>
                            <span className={cn(!r.chlorineOk && !r.voided && "text-red-700")}>{formatPpm(r.chlorinePpm)}</span> ·{" "}
                            <span className={cn(!r.phOk && !r.voided && "text-red-700")}>pH {r.ph}</span>
                          </span>
                          {r.voided ? (
                            <Badge tone="neutral">Anulada</Badge>
                          ) : r.chlorineOk && r.phOk ? (
                            <Badge tone="green">En rango</Badge>
                          ) : (
                            <Badge tone="red">Fuera de rango</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-sm text-ink-3 tabular-nums">
                          {longDate(r.date)} · #{r.folio} · {r.recorder}
                        </div>
                      </div>
                      <ChevronRight className="size-5 shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="mt-3 text-center text-[15px] text-ink-3 tabular-nums">
            {q.trim()
              ? `${filtered.length} de ${rows.length} coinciden con “${q.trim()}”` +
                (truncated ? `. La búsqueda solo revisa las ${rows.length} más recientes; usa las fechas para buscar más atrás.` : "")
              : truncated
                ? `Mostrando las ${rows.length} más recientes de ${total}. Usa las fechas para ver las demás.`
                : `${total} ${total === 1 ? "revisión" : "revisiones"}`}
          </p>
        </>
      )}
    </>
  );
}

// ───────────────────────── Vista mensual (la hoja en papel) ─────────────────────────

function MonthView({
  base,
  month,
  rows,
  today,
  onMonth,
  pending,
}: {
  base: string;
  month: string;
  rows: WaterRow[];
  today: string;
  onMonth: (m: string) => void;
  pending: boolean;
}) {
  const isCurrent = month === monthOf(today);
  const days = monthDays(month);
  const byDay = new Map(rows.map((r) => [r.date, r]));
  const deviations = rows.filter((r) => !r.chlorineOk || !r.phOk).length;
  // Rango guardado en el registro más reciente del mes: la hoja de un mes pasado no cambia.
  const chlorine = rows[0]?.chlorineRange ?? CHLORINE_LIMITS;
  const ph = rows[0]?.phRange ?? PH_LIMITS;
  // Si el rango cambió a mitad de mes se muestran todos: cada valor se juzgó con el de su día.
  const ranges = (latest: Range, all: Range[]) => {
    const others = [...new Set(all.map(formatRange))].filter((x) => x !== formatRange(latest));
    return { latest: formatRange(latest), others };
  };
  const chlorineRanges = ranges(chlorine, rows.map((x) => x.chlorineRange));
  const phRanges = ranges(ph, rows.map((x) => x.phRange));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button size="icon" variant="secondary" aria-label="Mes anterior" onClick={() => onMonth(shiftMonth(month, -1))}>
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center sm:flex-none sm:text-left">
          <div className="text-[13px] font-medium text-ink-3">Mes</div>
          <div className="font-semibold">{monthLabel(month)}</div>
        </div>
        <Button size="icon" variant="secondary" aria-label="Mes siguiente" disabled={isCurrent} onClick={() => onMonth(shiftMonth(month, 1))}>
          <ChevronRight />
        </Button>
        {!isCurrent && (
          <Button variant="ghost" onClick={() => onMonth(monthOf(today))}>
            Este mes
          </Button>
        )}
        <p className="w-full text-[15px] text-ink-2 tabular-nums sm:ml-auto sm:w-auto">
          {rows.length} {rows.length === 1 ? "día capturado" : "días capturados"} · {deviations} {deviations === 1 ? "desviación" : "desviaciones"}
        </p>
      </div>

      {/* Dos bloques, como el papel: 1–16 y 17–fin de mes. */}
      <div className={cn("grid gap-4 transition-opacity", pending && "opacity-60")}>
        {[days.slice(0, 16), days.slice(16)].map((block) => (
          <SheetBlock key={block[0]} base={base} days={block} byDay={byDay} today={today} chlorine={chlorine} />
        ))}
      </div>

      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
        <Legend>
          <span className="size-3 rounded-full bg-brand-500" /> En rango
        </Legend>
        <Legend>
          <span className="size-3 rounded-full bg-red-600" /> Fuera de rango
        </Legend>
        <span>
          Cloro {chlorineRanges.latest} ppm
          <OtherRanges values={chlorineRanges.others} /> · pH {phRanges.latest}
          <OtherRanges values={phRanges.others} />
        </span>
      </p>
    </>
  );
}

function OtherRanges({ values }: { values: string[] }) {
  if (values.length === 0) return null;
  return <span className="font-semibold text-amber-700"> (en el mes también {values.join(", ")})</span>;
}

function SheetBlock({
  base,
  days,
  byDay,
  today,
  chlorine,
}: {
  base: string;
  days: string[];
  byDay: Map<string, WaterRow>;
  today: string;
  chlorine: Range;
}) {
  // En pantallas angostas abre en el día de hoy (o al final del bloque si ya pasó).
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    const col = el?.querySelector<HTMLElement>("[data-today]");
    if (el && col) el.scrollLeft = col.offsetLeft + col.offsetWidth - el.clientWidth;
  }, []);

  const rowHead = "sticky left-0 z-10 bg-surface pr-2 text-left font-semibold whitespace-nowrap";
  const dayLabel = (r: WaterRow) => formatISODate(r.date, { day: "numeric", month: "short" });

  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div ref={scroller} className="relative overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-center text-[15px] tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={cn(rowHead, "w-14 text-[13px] text-ink-2")}>
                Día
              </th>
              {days.map((d) => (
                <th
                  key={d}
                  scope="col"
                  data-today={d === today ? "" : undefined}
                  className={cn("h-9 w-[3.3125rem] text-[13px] font-semibold", d > today ? "text-ink-3/60" : "text-ink-2")}
                >
                  <span className={cn(d === today && "inline-grid size-7 place-items-center rounded-full bg-ink text-white")}>{Number(d.slice(8))}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CHLORINE_LEVELS.map((level) => {
              return (
                <tr key={level} className="border-t border-line">
                  <th scope="row" className={rowHead}>
                    {level} <span className="text-[13px] font-normal text-ink-3">ppm</span>
                  </th>
                  {days.map((d) => {
                    const r = byDay.get(d);
                    return (
                      // Sombreado = fuera del rango con el que se juzgó ese día.
                      <td key={d} className={cn("h-13 border-l border-line p-1", !inRange(r?.chlorineRange ?? chlorine, level) && "bg-ink/[0.045]")}>
                        {r?.chlorinePpm === level && (
                          <Link
                            href={`${base}/${r.id}`}
                            aria-label={`${dayLabel(r)}: ${formatPpm(level)}${r.chlorineOk ? "" : ", fuera de rango"}`}
                            className="pressable grid h-11 place-items-center"
                          >
                            <span className={cn("grid size-7 place-items-center rounded-full text-white", r.chlorineOk ? "bg-brand-500" : "bg-red-600")}>
                              {r.chlorineOk ? <Check className="size-4" strokeWidth={3} /> : <X className="size-4" strokeWidth={3} />}
                            </span>
                          </Link>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr className="border-t-2 border-line">
              <th scope="row" className={rowHead}>
                pH
              </th>
              {days.map((d) => {
                const r = byDay.get(d);
                return (
                  <td key={d} className="h-13 border-l border-line p-1">
                    {r && (
                      <Link
                        href={`${base}/${r.id}`}
                        aria-label={`${dayLabel(r)}: pH ${r.ph}${r.phOk ? "" : ", fuera de rango"}`}
                        className={cn("pressable grid h-11 place-items-center rounded-lg text-[15px] font-semibold", r.phOk ? "text-brand-800" : "bg-red-600 text-white")}
                      >
                        {r.ph}
                      </Link>
                    )}
                  </td>
                );
              })}
            </tr>
            <tr className="border-t border-line">
              <th scope="row" className={cn(rowHead, "text-[13px] font-medium text-ink-3")}>
                Inic.
              </th>
              {days.map((d) => {
                const r = byDay.get(d);
                return (
                  <td key={d} className="h-9 border-l border-line text-[13px] text-ink-3" title={r?.recorder}>
                    {r && initials(r.recorder)}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}
