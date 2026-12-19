"use client";

import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, List, Snowflake, ThermometerSnowflake, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { formatISODate } from "@/lib/entries";
import {
  CHART_SCALE,
  COLD_UNITS,
  EMPTY_TEMP_FILTERS,
  formatTemp,
  isSlot,
  limitsOf,
  longDate,
  monthLabel,
  monthOf,
  rangeLabel,
  shiftMonth,
  SLOTS,
  TEMP_STATUS,
  tempFiltersToSearch,
  type ColdUnit,
  type TempFilters,
  type TempStatusKey,
} from "@/lib/temperatures";
import { cn, normalize } from "@/lib/utils";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { Spinner } from "@/components/ui/spinner";

export type TempRow = {
  id: string;
  folio: number;
  date: string;
  slot: number;
  recorder: string;
  /** Equipos fuera de rango o sin lectura. */
  deviations: string[];
  voided: boolean;
};

type Cell = { temp: number | null; oos: boolean; ok: boolean; name: string; min: number | null; max: number | null };
export type MonthData = {
  month: string;
  days: string[];
  logs: {
    id: string;
    date: string;
    slot: 6 | 12;
    initials: string;
    recorder: string;
    readings: Record<string, Cell>;
  }[];
};

export function TempList({
  base,
  rows,
  total,
  truncated,
  filters,
  month,
  today,
}: {
  base: string;
  rows: TempRow[];
  total: number;
  truncated: boolean;
  filters: TempFilters;
  month: MonthData | null;
  today: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const [requested, setRequested] = useState<TempFilters | null>(null);
  const f = pending && requested ? requested : filters;

  const apply = (patch: Partial<TempFilters>) => {
    const next = { ...f, ...patch };
    setRequested(next);
    const qs = tempFiltersToSearch(next);
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
  };

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return rows;
    return rows.filter((r) =>
      normalize(
        `${r.recorder} #${r.folio} ${r.deviations.join(" ")} ${formatISODate(r.date, { weekday: "long", day: "numeric", month: "long" })}`,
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
            { value: "list", label: "Rondas", icon: <List /> },
            { value: "month", label: "Mes", icon: <CalendarDays /> },
          ]}
        />
        {pending && <Spinner className="size-5 text-ink-3" />}
      </div>

      {f.view === "month" && month ? (
        <MonthView base={base} data={month} today={today} onMonth={(m) => apply({ month: m })} pending={pending} />
      ) : (
        <>
          <Card className="mb-4 grid gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBar
                value={query}
                onChange={setQuery}
                placeholder="Buscar quién registró, equipo o folio"
                aria-label="Buscar rondas"
                className="min-w-[min(100%,18rem)] flex-1"
              />
              {anything && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    apply({ ...EMPTY_TEMP_FILTERS, view: f.view });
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
                  options={(Object.keys(TEMP_STATUS) as TempStatusKey[]).map((k) => ({ value: k, label: TEMP_STATUS[k] }))}
                />
              </FilterField>
            </div>
          </Card>

          <Card className={cn("overflow-hidden transition-opacity", pending && "opacity-60")}>
            {filtered.length === 0 ? (
              <EmptyState icon={<ClipboardList />} title={anything ? "Sin rondas con estos filtros" : "Aún no hay rondas"}>
                {anything
                  ? "Cambia o quita algún filtro para ver más registros."
                  : "Cuando se registre la primera ronda de temperaturas aparecerá aquí."}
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
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("font-semibold", r.voided && "text-ink-3 line-through")}>
                            {longDate(r.date)} · {isSlot(r.slot) ? SLOTS[r.slot] : r.slot}
                          </span>
                          {r.voided ? (
                            <Badge tone="neutral">Anulada</Badge>
                          ) : r.deviations.length > 0 ? (
                            <Badge tone="red">
                              {r.deviations.length} {r.deviations.length === 1 ? "desviación" : "desviaciones"}
                            </Badge>
                          ) : (
                            <Badge tone="green">Todo en rango</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-sm text-ink-3 tabular-nums">
                          #{r.folio} · Registró {r.recorder}
                          {r.deviations.length > 0 && !r.voided && ` · ${r.deviations.join(", ")}`}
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
                (truncated ? `. La búsqueda solo revisa las ${rows.length} rondas más recientes; usa las fechas para buscar más atrás.` : "")
              : truncated
                ? `Mostrando las ${rows.length} más recientes de ${total}. Usa las fechas para ver las demás.`
                : `${total} ${total === 1 ? "ronda" : "rondas"}`}
          </p>
        </>
      )}
    </>
  );
}

export function DayBadge({ iso }: { iso: string }) {
  return (
    <div className="grid w-14 shrink-0 place-items-center rounded-xl bg-canvas py-1.5 ring-1 ring-line">
      <span className="text-[13px] font-medium text-ink-3 uppercase">{formatISODate(iso, { month: "short" }).replace(".", "")}</span>
      <span className="text-xl leading-tight font-bold tabular-nums">{Number(iso.slice(8))}</span>
    </div>
  );
}

// ───────────────────────── Vista mensual (la hoja en papel) ─────────────────────────

function MonthView({
  base,
  data,
  today,
  onMonth,
  pending,
}: {
  base: string;
  data: MonthData;
  today: string;
  onMonth: (m: string) => void;
  pending: boolean;
}) {
  const isCurrent = data.month === monthOf(today);
  // Rondas esperadas: dos por día transcurrido del mes.
  const elapsed = data.days.filter((d) => d <= today).length;
  const deviations = data.logs.reduce((n, l) => n + Object.values(l.readings).filter((c) => !c.ok).length, 0);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button size="icon" variant="secondary" aria-label="Mes anterior" onClick={() => onMonth(shiftMonth(data.month, -1))}>
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center sm:flex-none sm:text-left">
          <div className="text-[13px] font-medium text-ink-3">Mes</div>
          <div className="font-semibold">{monthLabel(data.month)}</div>
        </div>
        <Button size="icon" variant="secondary" aria-label="Mes siguiente" disabled={isCurrent} onClick={() => onMonth(shiftMonth(data.month, 1))}>
          <ChevronRight />
        </Button>
        {!isCurrent && (
          <Button variant="ghost" onClick={() => onMonth(monthOf(today))}>
            Este mes
          </Button>
        )}
        <p className="w-full text-[15px] text-ink-2 tabular-nums sm:ml-auto sm:w-auto">
          {data.logs.length} de {elapsed * 2} rondas · {deviations} {deviations === 1 ? "desviación" : "desviaciones"}
        </p>
      </div>

      <div className={cn("grid gap-4 transition-opacity md:grid-cols-2", pending && "opacity-60")}>
        {COLD_UNITS.map((u) => (
          <UnitMonth key={u.key} base={base} unit={u} data={data} today={today} />
        ))}
      </div>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
        <Legend>
          <span className="size-3 rounded-full bg-brand-500" /> En rango
        </Legend>
        <Legend>
          <span className="size-3 rounded-full bg-red-600" /> Fuera de rango
        </Legend>
        <Legend>
          <span className="h-3 w-5 rounded-sm bg-brand-500/15 ring-1 ring-brand-500/30" /> Rango aceptable
        </Legend>
      </p>
    </>
  );
}

const W = 360;
const H = 150;
const PAD = { l: 30, r: 6, t: 8, b: 20 };

/** Una tarjeta por equipo: gráfica del mes (como los puntos del papel) y, al tocar, la tabla de valores. */
function UnitMonth({ base, unit, data, today }: { base: string; unit: ColdUnit; data: MonthData; today: string }) {
  const [table, setTable] = useState(false);
  const scale = CHART_SCALE[unit.kind];
  // Nombre y rango guardados en las lecturas del mes (el más reciente); si no hay, los vigentes.
  const saved = data.logs.map((l) => l.readings[unit.key]).filter((c): c is Cell => !!c);
  const latest = saved.at(-1);
  const lim = latest ? { min: latest.min, max: latest.max } : limitsOf(unit);
  const name = latest?.name ?? unit.name;
  const others = [...new Set(saved.map((c) => rangeLabel({ min: c.min, max: c.max })))].filter((r) => r !== rangeLabel(lim));
  const n = data.days.length * 2;
  const x = (dayIdx: number, slot: 6 | 12) => PAD.l + ((dayIdx * 2 + (slot === 12 ? 1 : 0) + 0.5) / n) * (W - PAD.l - PAD.r);
  const clamp = (t: number) => Math.min(scale.max, Math.max(scale.min, t));
  const y = (t: number) => PAD.t + ((scale.max - clamp(t)) / (scale.max - scale.min)) * (H - PAD.t - PAD.b);
  const dayIndex = new Map(data.days.map((d, i) => [d, i]));

  const points = data.logs
    .map((l) => ({ log: l, cell: l.readings[unit.key] }))
    .filter((p): p is { log: MonthData["logs"][number]; cell: Cell } => !!p.cell && p.cell.temp !== null)
    .map((p) => ({
      ...p,
      cx: x(dayIndex.get(p.log.date) ?? 0, p.log.slot),
      cy: y(p.cell.temp!),
    }));
  const bad = points.filter((p) => !p.cell.ok).length;
  const ticks = unit.kind === "congelador" ? [0, -4, -10, -18] : [0, 4, 8, 12];
  const bandTop = y(lim.max ?? scale.max);
  const bandBottom = y(lim.min ?? scale.min);

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-2 flex items-start gap-2">
        {unit.kind === "congelador" ? (
          <Snowflake className="mt-0.5 size-5 text-sky-600" />
        ) : (
          <ThermometerSnowflake className="mt-0.5 size-5 text-ink-3" />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">
            {name} <span className="font-normal text-ink-3">· {unit.location}</span>
          </h3>
          <p className="text-[13px] text-ink-3">
            Rango {rangeLabel(lim)}
            {others.length > 0 && <span className="font-semibold text-amber-700"> (en el mes también {others.join(", ")})</span>} · {points.length}{" "}
            lecturas
            {bad > 0 && <span className="font-semibold text-red-700"> · {bad} fuera de rango</span>}
          </p>
        </div>
        <Button variant="ghost" onClick={() => setTable((t) => !t)} aria-expanded={table}>
          {table ? "Gráfica" : "Valores"}
        </Button>
      </div>

      {table ? (
        <MonthTable base={base} unit={unit} data={data} today={today} />
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Temperaturas de ${name} en ${monthLabel(data.month)}`}>
          <rect x={PAD.l} y={bandTop} width={W - PAD.l - PAD.r} height={Math.max(0, bandBottom - bandTop)} className="fill-brand-500/10" />
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="stroke-ink/10" strokeWidth={1} />
              <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" className="fill-ink-3 text-[13px] tabular-nums">
                {t < 0 ? `−${-t}` : t}
              </text>
            </g>
          ))}
          {data.days.map((d, i) =>
            (i + 1) % 5 === 0 || i === 0 ? (
              <text key={d} x={x(i, 6) + (W - PAD.l - PAD.r) / n / 2} y={H - 6} textAnchor="middle" className="fill-ink-3 text-[13px] tabular-nums">
                {i + 1}
              </text>
            ) : null,
          )}
          {points.length > 1 && (
            <polyline
              points={points.map((p) => `${p.cx},${p.cy}`).join(" ")}
              fill="none"
              className="stroke-ink/25"
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          )}
          {points.map((p) => (
            <circle key={p.log.id} cx={p.cx} cy={p.cy} r={3} className={p.cell.ok ? "fill-brand-500" : "fill-red-600"}>
              <title>{`${formatISODate(p.log.date, { day: "numeric", month: "short" })} ${SLOTS[p.log.slot]}: ${formatTemp(p.cell.temp!)} (${p.log.initials})`}</title>
            </circle>
          ))}
        </svg>
      )}
    </Card>
  );
}

/** Los valores del mes como el papel: días en columnas, 6:00 y 12:00 en filas, e iniciales. */
function MonthTable({ base, unit, data, today }: { base: string; unit: ColdUnit; data: MonthData; today: string }) {
  const byKey = new Map(data.logs.map((l) => [`${l.date}|${l.slot}`, l]));
  const days = data.days.filter((d) => d <= today);
  // Abre en los días más recientes (como seguir la hoja del día).
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  return (
    <div ref={scroller} className="overflow-x-auto">
      <table className="border-collapse text-center text-[13px] tabular-nums">
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 bg-surface pr-2 text-left font-semibold text-ink-2">
              Día
            </th>
            {days.map((d) => (
              <th key={d} scope="col" className="min-w-11 px-1 font-semibold text-ink-2">
                {Number(d.slice(8))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {([6, 12] as const).map((slot) => (
            <tr key={slot}>
              <th scope="row" className="sticky left-0 bg-surface pr-2 text-left font-medium text-ink-3">
                {SLOTS[slot]}
              </th>
              {days.map((d) => {
                const log = byKey.get(`${d}|${slot}`);
                const c = log?.readings[unit.key];
                return (
                  <td key={d} className="px-1 py-1">
                    {log && c ? (
                      <Link
                        href={`${base}/${log.id}`}
                        className={cn(
                          "pressable grid h-11 min-w-11 place-items-center rounded-lg px-1 font-semibold",
                          c.oos ? "bg-amber-50 text-amber-800" : c.ok ? "bg-brand-50 text-brand-800" : "bg-red-600 text-white",
                        )}
                        aria-label={`${formatISODate(d, { day: "numeric", month: "short" })} ${SLOTS[slot]}: ${c.oos ? "fuera de servicio" : formatTemp(c.temp!)}`}
                      >
                        {c.oos ? "F/S" : c.temp! < 0 ? `−${Math.abs(c.temp!)}` : c.temp}
                      </Link>
                    ) : (
                      <span className="grid h-11 min-w-11 place-items-center text-ink-3">·</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <th scope="row" className="sticky left-0 bg-surface pr-2 text-left font-medium text-ink-3">
              Inic.
            </th>
            {days.map((d) => (
              <td key={d} className="px-1 text-[13px] leading-tight text-ink-3">
                {[byKey.get(`${d}|6`)?.initials, byKey.get(`${d}|12`)?.initials].filter(Boolean).join(" ") || "—"}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function Legend({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5">{children}</span>;
}

export function FilterField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <span className="px-1 text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
    </div>
  );
}
