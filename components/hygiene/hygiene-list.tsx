"use client";

import { CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, List, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState, useTransition, type ReactNode } from "react";
import { formatISODate } from "@/lib/entries";
import {
  EMPTY_HYGIENE_FILTERS,
  HYGIENE_STATUS,
  hygieneFiltersToSearch,
  longDate,
  shiftWeek,
  weekDays,
  type HygieneFilters,
  type HygieneStatusKey,
} from "@/lib/hygiene";
import { cn, normalize } from "@/lib/utils";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { Spinner } from "@/components/ui/spinner";

export type HygieneRow = {
  id: string;
  folio: number;
  date: string;
  reviewer: string;
  workers: number;
  observations: number;
  /** Nombres de los trabajadores revisados (para la búsqueda). */
  names: string;
  voided: boolean;
};

export type WeekGrid = {
  /** Lunes de la semana. */
  week: string;
  days: string[];
  /** Día → revisión vigente. */
  checks: Record<string, { id: string; reviewer: string }>;
  workers: { id: string; name: string }[];
  /** "workerId|día" → número de rubros deficientes (0 = todo bien). Sin llave = no vino. */
  cells: Record<string, number>;
};

export function HygieneList({
  base,
  rows,
  total,
  truncated,
  filters,
  week,
  today,
}: {
  base: string;
  rows: HygieneRow[];
  total: number;
  truncated: boolean;
  filters: HygieneFilters;
  week: WeekGrid | null;
  today: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const [requested, setRequested] = useState<HygieneFilters | null>(null);
  const f = pending && requested ? requested : filters;

  const apply = (patch: Partial<HygieneFilters>) => {
    const next = { ...f, ...patch };
    setRequested(next);
    const qs = hygieneFiltersToSearch(next);
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
  };

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return rows;
    return rows.filter((r) => normalize(`${r.names} ${r.reviewer} #${r.folio} ${formatISODate(r.date, { weekday: "long", day: "numeric", month: "long" })}`).includes(nq));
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
            { value: "list", label: "Por día", icon: <List /> },
            { value: "week", label: "Semana", icon: <CalendarDays /> },
          ]}
        />
        {pending && <Spinner className="size-5 text-ink-3" />}
      </div>

      {f.view === "week" && week ? (
        <WeekView base={base} week={week} today={today} onWeek={(w) => apply({ week: w })} pending={pending} />
      ) : (
        <>
          <Card className="mb-4 grid gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBar
                value={query}
                onChange={setQuery}
                placeholder="Buscar trabajador, quién revisó o folio"
                aria-label="Buscar revisiones"
                className="min-w-[min(100%,18rem)] flex-1"
                autoCapitalize="words"
              />
              {anything && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    apply({ ...EMPTY_HYGIENE_FILTERS, view: f.view });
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
                  // Como en Entradas: solo «Desde» filtra ese día; el campo lo dice en vez de «Cualquier fecha».
                  placeholder={f.from ? "Mismo día" : "Cualquier fecha"}
                  value={f.to}
                  min={f.from || undefined}
                  max={today}
                  onChange={(v) => apply({ to: v, from: f.from && f.from > v ? v : f.from })}
                  onClear={() => apply({ to: "" })}
                />
              </FilterField>
              <FilterField label="Estado" className="w-full sm:w-auto">
                <SegmentedControl
                  fullWidth
                  aria-label="Estado"
                  value={f.status}
                  onChange={(status) => apply({ status })}
                  options={(Object.keys(HYGIENE_STATUS) as HygieneStatusKey[]).map((k) => ({ value: k, label: HYGIENE_STATUS[k] }))}
                />
              </FilterField>
            </div>
          </Card>

          <Card className={cn("overflow-hidden transition-opacity", pending && "opacity-60")}>
            {filtered.length === 0 ? (
              <EmptyState icon={<ClipboardList />} title={anything ? "Sin revisiones con estos filtros" : "Aún no hay revisiones"}>
                {anything ? "Cambia o quita algún filtro para ver más registros." : "Cuando se registre la primera revisión del día aparecerá aquí."}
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
                          <span className={cn("font-semibold", r.voided && "text-ink-3 line-through")}>{longDate(r.date)}</span>
                          {r.voided ? (
                            <Badge tone="neutral">Anulada</Badge>
                          ) : r.observations > 0 ? (
                            <Badge tone="red">
                              {r.observations} con {r.observations === 1 ? "observación" : "observaciones"}
                            </Badge>
                          ) : (
                            <Badge tone="green">Todos cumplen</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-sm text-ink-3 tabular-nums">
                          #{r.folio} · {r.workers} {r.workers === 1 ? "trabajador" : "trabajadores"} · Revisó {r.reviewer}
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
              ? `${filtered.length} de ${rows.length} coinciden con “${q.trim()}”`
              : truncated
                ? `Mostrando las ${rows.length} más recientes de ${total}. Usa las fechas para ver las demás.`
                : `${total} ${total === 1 ? "revisión" : "revisiones"}`}
          </p>
        </>
      )}
    </>
  );
}

function DayBadge({ iso }: { iso: string }) {
  return (
    <div className="grid w-14 shrink-0 place-items-center rounded-xl bg-canvas py-1.5 ring-1 ring-line">
      <span className="text-[13px] font-medium text-ink-3 uppercase">{formatISODate(iso, { month: "short" }).replace(".", "")}</span>
      <span className="text-xl leading-tight font-bold tabular-nums">{Number(iso.slice(8))}</span>
    </div>
  );
}

/** La semana como en el Excel: trabajadores × días. Cada día abre su revisión. */
function WeekView({
  base,
  week,
  today,
  onWeek,
  pending,
}: {
  base: string;
  week: WeekGrid;
  today: string;
  onWeek: (iso: string) => void;
  pending: boolean;
}) {
  const thisWeek = weekDays(today)[0];
  const sunday = weekDays(week.week)[6];
  const isCurrent = week.week === thisWeek;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button size="icon" variant="secondary" aria-label="Semana anterior" onClick={() => onWeek(shiftWeek(week.week, -1))}>
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center sm:flex-none sm:text-left">
          <div className="text-[13px] font-medium text-ink-3">Semana</div>
          <div className="font-semibold">
            {formatISODate(week.week, { day: "numeric", month: "short" })} – {formatISODate(sunday, { day: "numeric", month: "short", year: "numeric" })}
          </div>
        </div>
        <Button size="icon" variant="secondary" aria-label="Semana siguiente" disabled={isCurrent} onClick={() => onWeek(shiftWeek(week.week, 1))}>
          <ChevronRight />
        </Button>
        {!isCurrent && (
          <Button variant="ghost" onClick={() => onWeek(today)}>
            Esta semana
          </Button>
        )}
      </div>

      <Card className={cn("overflow-hidden transition-opacity", pending && "opacity-60")}>
        {week.workers.length === 0 ? (
          <EmptyState icon={<CalendarDays />} title="Sin revisiones esta semana">
            Usa las flechas para ver otra semana.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] border-collapse text-left">
              <thead>
                <tr className="border-b border-line bg-canvas/60">
                  <th scope="col" className="sticky left-0 bg-canvas py-2 pr-2 pl-4 text-[13px] font-semibold text-ink-2 sm:pl-5">
                    Trabajador
                  </th>
                  {week.days.map((d) => {
                    const c = week.checks[d];
                    const label = formatISODate(d, { weekday: "short", day: "numeric" });
                    return (
                      <th key={d} scope="col" className="px-1 py-1 text-center text-[13px] font-semibold text-ink-2 capitalize">
                        {c ? (
                          <Link href={`${base}/${c.id}`} className="pressable inline-flex min-h-11 items-center rounded-lg px-2 text-brand-700 hover:bg-brand-50">
                            {label}
                          </Link>
                        ) : (
                          <span className="inline-flex min-h-11 items-center px-2 text-ink-3">{label}</span>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {week.workers.map((w) => (
                  <tr key={w.id}>
                    <th scope="row" className="sticky left-0 h-12 max-w-56 truncate bg-surface py-1.5 pr-2 pl-4 font-medium sm:pl-5">
                      {w.name}
                    </th>
                    {week.days.map((d) => (
                      <td key={d} className="px-1 py-1.5 text-center">
                        <WeekCell value={week.cells[`${w.id}|${d}`]} hasCheck={!!week.checks[d]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-line bg-canvas/60 text-[13px] text-ink-3">
                  <th scope="row" className="sticky left-0 bg-canvas py-2 pr-2 pl-4 font-medium sm:pl-5">
                    Revisó
                  </th>
                  {week.days.map((d) => (
                    <td key={d} className="max-w-28 truncate px-1 py-2 text-center">
                      {week.checks[d]?.reviewer.split(" ")[0] ?? "—"}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
        <Legend>
          <WeekCell value={0} hasCheck /> Cumple todo
        </Legend>
        <Legend>
          <WeekCell value={2} hasCheck /> Rubros deficientes
        </Legend>
        <Legend>
          <WeekCell value={undefined} hasCheck /> No vino
        </Legend>
      </p>
    </>
  );
}

function WeekCell({ value, hasCheck }: { value: number | undefined; hasCheck: boolean }) {
  if (!hasCheck) return <span className="text-ink-3">·</span>;
  if (value === undefined) return <span className="mx-auto block w-7 text-[13px] text-ink-3">—</span>;
  if (value === 0)
    return (
      <span aria-label="Cumple todo" className="mx-auto grid size-7 place-items-center rounded-lg bg-brand-500 text-white">
        <Check className="size-4" strokeWidth={3} />
      </span>
    );
  return (
    <span aria-label={`${value} rubros deficientes`} className="mx-auto grid size-7 place-items-center rounded-lg bg-red-600 text-[14px] font-bold text-white tabular-nums">
      {value}
    </span>
  );
}

function Legend({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 [&>span]:mx-0">{children}</span>;
}

function FilterField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <span className="px-1 text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
    </div>
  );
}
