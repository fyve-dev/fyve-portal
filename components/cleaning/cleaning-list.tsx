"use client";

import { CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, List, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import {
  CLEANING_STATUS,
  cleaningFiltersToSearch,
  DEPARTMENT_KEYS,
  DEPARTMENTS,
  EMPTY_CLEANING_FILTERS,
  FREQUENCIES,
  groupByArea,
  isSunday,
  type CleaningFilters,
  type CleaningStatusKey,
  type DepartmentKey,
  type FrequencyKey,
} from "@/lib/cleaning";
import { formatISODate } from "@/lib/entries";
import { longDate, monthLabel, monthOf, shiftMonth } from "@/lib/temperatures";
import { cn, normalize } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { Spinner } from "@/components/ui/spinner";
import { DepartmentIcon } from "./department-icon";

export type CleaningRow = {
  id: string;
  folio: number;
  formatCode: string;
  department: DepartmentKey;
  date: string;
  recorder: string;
  workers: string[];
  notDone: string[];
  voided: boolean;
};

export type TodayCard = { department: DepartmentKey; logId: string | null; notDone: number; pending: number; overdue: number };

export type CleaningMonth = {
  department: DepartmentKey;
  month: string;
  days: string[];
  /** Primer registro del departamento: los días anteriores no cuentan como faltantes. */
  since: string | null;
  items: { id: string; areaKey: string; name: string; frequency: FrequencyKey }[];
  logs: { id: string; date: string; initials: string[]; workers: string[]; cells: Record<string, boolean> }[];
};

export function CleaningList({
  base,
  rows,
  total,
  truncated,
  filters,
  month,
  today,
  todayCards,
  canSubmit,
}: {
  base: string;
  rows: CleaningRow[];
  total: number;
  truncated: boolean;
  filters: CleaningFilters;
  month: CleaningMonth | null;
  today: string;
  todayCards: TodayCard[];
  canSubmit: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const [requested, setRequested] = useState<CleaningFilters | null>(null);
  const f = pending && requested ? requested : filters;

  const apply = (patch: Partial<CleaningFilters>) => {
    const next = { ...f, ...patch };
    setRequested(next);
    const qs = cleaningFiltersToSearch(next);
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
  };

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return rows;
    return rows.filter((r) =>
      normalize(
        `${r.recorder} ${r.workers.join(" ")} ${r.formatCode} #${r.folio} ${DEPARTMENTS[r.department].label} ${r.notDone.join(" ")} ${formatISODate(r.date, { weekday: "long", day: "numeric", month: "long" })}`,
      ).includes(nq),
    );
  }, [rows, q]);

  const anything = !!(f.department || f.from || f.to || f.status !== "all" || query.trim());

  return (
    <>
      <section aria-labelledby="today-h" className="mb-6">
        <h2 id="today-h" className="mb-3 text-lg">
          Hoy <span className="font-normal text-ink-3">· {longDate(today).toLowerCase()}</span>
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {todayCards.map((c) => (
            <li key={c.department}>
              <TodayLink base={base} card={c} canSubmit={canSubmit} sunday={isSunday(today)} />
            </li>
          ))}
        </ul>
      </section>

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

      {f.view === "month" && month ? (
        <MonthView base={base} data={month} today={today} pending={pending} onMonth={(m) => apply({ month: m })} onDepartment={(department) => apply({ department })} />
      ) : (
        <>
          <Card className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBar
                value={query}
                onChange={setQuery}
                placeholder="Buscar persona, actividad o folio"
                aria-label="Buscar registros"
                className="min-w-[min(100%,18rem)] flex-1"
              />
              {anything && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    apply({ ...EMPTY_CLEANING_FILTERS, view: f.view });
                  }}
                >
                  <X /> Limpiar filtros
                </Button>
              )}
            </div>
            {/* Cuatro nombres largos: en teléfono, dos por fila en lugar de cortarse. */}
            <div role="radiogroup" aria-label="Departamento" className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {(["", ...DEPARTMENT_KEYS] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={f.department === k}
                  onClick={() => apply({ department: k })}
                  className={cn("pressable h-11 rounded-xl px-2 font-medium", f.department === k ? ui.selected : cn(ui.raised, "text-ink-2"))}
                >
                  {k ? DEPARTMENTS[k].label : "Todos"}
                </button>
              ))}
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
                  className="max-sm:[&_button]:flex-auto max-sm:[&_button]:px-2"
                  value={f.status}
                  onChange={(status) => apply({ status })}
                  options={(Object.keys(CLEANING_STATUS) as CleaningStatusKey[]).map((k) => ({ value: k, label: CLEANING_STATUS[k] }))}
                />
              </FilterField>
            </div>
          </Card>

          <Card className={cn("overflow-hidden transition-opacity", pending && "opacity-60")}>
            {filtered.length === 0 ? (
              <EmptyState icon={<ClipboardList />} title={anything ? "Sin registros con estos filtros" : "Aún no hay registros"}>
                {anything ? "Cambia o quita algún filtro para ver más registros." : "Cuando se registre la primera limpieza aparecerá aquí."}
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
                          <span className={cn("font-semibold", r.voided && "text-ink-3 line-through")}>{DEPARTMENTS[r.department].label}</span>
                          {r.voided ? (
                            <Badge tone="neutral">Anulado</Badge>
                          ) : r.notDone.length > 0 ? (
                            <Badge tone="red">{r.notDone.length} sin realizar</Badge>
                          ) : (
                            <Badge tone="green">Todo realizado</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-sm text-ink-3 tabular-nums">
                          {r.formatCode} #{r.folio} · {longDate(r.date)}
                          {r.workers.length > 0 && ` · Limpió ${r.workers.join(", ")}`}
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
                (truncated ? `. La búsqueda solo revisa los ${rows.length} más recientes; usa las fechas para buscar más atrás.` : "")
              : truncated
                ? `Mostrando los ${rows.length} más recientes de ${total}. Usa las fechas para ver los demás.`
                : `${total} ${total === 1 ? "registro" : "registros"}`}
          </p>
        </>
      )}
    </>
  );
}

/** Estado de hoy de un departamento: lleva al registro o directo a llenarlo. */
function TodayLink({ base, card: c, canSubmit, sunday }: { base: string; card: TodayCard; canSubmit: boolean; sunday: boolean }) {
  const d = DEPARTMENTS[c.department];
  const body = (
    <Card className="flex h-full items-center gap-3 p-4 lg:gap-4">
      <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl", c.logId ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-600")}>
        {c.logId ? <Check className="size-7" strokeWidth={3} /> : <DepartmentIcon department={c.department} className="size-7" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] leading-tight font-semibold">{d.label}</span>
        <span className="mt-0.5 block text-[15px] text-ink-2">{c.logId ? "Registrado" : sunday ? "Sin registrar (domingo)" : "Falta registrar"}</span>
        {(c.notDone > 0 || c.pending > 0) && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {c.notDone > 0 && <Badge tone="red">{c.notDone} sin realizar</Badge>}
            {c.overdue > 0 && (
              <Badge tone="amber">
                {c.overdue} {c.overdue === 1 ? "atrasada" : "atrasadas"}
              </Badge>
            )}
            {c.pending - c.overdue > 0 && <Badge>{c.pending - c.overdue} por hacer</Badge>}
          </span>
        )}
      </span>
      {(c.logId || canSubmit) && <ChevronRight className="size-5 shrink-0 text-ink-3 md:max-lg:hidden" />}
    </Card>
  );
  const href = c.logId ? `${base}/${c.logId}` : canSubmit ? `${base}/nueva?department=${c.department}` : null;
  return href ? (
    <Link href={href} className="pressable block h-full rounded-[var(--radius-card)]">
      {body}
    </Link>
  ) : (
    body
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

// ───────────────────────── Vista mensual (la hoja en papel) ─────────────────────────

function MonthView({
  base,
  data,
  today,
  pending,
  onMonth,
  onDepartment,
}: {
  base: string;
  data: CleaningMonth;
  today: string;
  pending: boolean;
  onMonth: (m: string) => void;
  onDepartment: (d: DepartmentKey) => void;
}) {
  const isCurrent = data.month === monthOf(today);
  const byDay = new Map(data.logs.map((l) => [l.date, l]));
  const workdays = data.days.filter((d) => d <= today && !isSunday(d) && !!data.since && d >= data.since);
  const captured = workdays.filter((d) => byDay.has(d)).length;
  const groups = groupByArea(data.department, data.items);

  // En el mes en curso abre en los días más recientes (como seguir la hoja del día).
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const last = isCurrent ? el.querySelector<HTMLElement>(`[data-day="${today}"]`) : null;
    el.scrollLeft = last ? last.offsetLeft + last.offsetWidth - el.clientWidth : 0;
  }, [data.month, data.department, isCurrent, today]);

  return (
    <>
      <SegmentedControl
        fullWidth
        aria-label="Departamento"
        className="mb-4 max-sm:[&_button]:flex-auto max-sm:[&_button]:px-1 max-sm:[&_button]:text-[14px]"
        value={data.department}
        onChange={onDepartment}
        options={DEPARTMENT_KEYS.map((k) => ({ value: k, label: DEPARTMENTS[k].label, icon: <DepartmentIcon department={k} className="max-sm:hidden" /> }))}
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button size="icon" variant="secondary" aria-label="Mes anterior" onClick={() => onMonth(shiftMonth(data.month, -1))}>
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center sm:flex-none sm:text-left">
          <div className="text-[13px] font-medium text-ink-3">{DEPARTMENTS[data.department].formatCode}</div>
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
          {captured} de {workdays.length} días registrados
        </p>
      </div>

      <Card className={cn("overflow-hidden transition-opacity", pending && "opacity-60")}>
        {groups.length === 0 ? (
          <EmptyState icon={<CalendarDays />} title="Sin registros este mes">
            Usa las flechas para ver otro mes.
          </EmptyState>
        ) : (
          <div ref={scroller} className="relative max-h-[calc(100dvh-7rem)] overflow-auto overscroll-x-contain">
            <table className="border-separate border-spacing-0 text-left text-[15px]">
              <thead className="sticky top-0 z-20">
                <tr className="text-[13px] font-semibold text-ink-2">
                  <th scope="col" className={cn(STICKY, "border-b border-line bg-canvas py-1")}>
                    Equipo / área
                  </th>
                  {data.days.map((d) => {
                    const log = byDay.get(d);
                    const label = (
                      <>
                        <span className="text-[13px] font-normal uppercase">{formatISODate(d, { weekday: "narrow" })}</span>
                        <span className="tabular-nums">{Number(d.slice(8))}</span>
                      </>
                    );
                    return (
                      <th key={d} data-day={d} scope="col" className={cn("border-b border-line bg-canvas px-1 py-0 text-center", isSunday(d) && "text-ink-3", d === today && "bg-brand-50")}>
                        {log ? (
                          <Link
                            href={`${base}/${log.id}`}
                            aria-label={`Ver registro del ${formatISODate(d, { day: "numeric", month: "long" })}`}
                            className="pressable grid h-12 min-w-11 place-items-center content-center rounded-lg text-brand-700 hover:bg-brand-50"
                          >
                            {label}
                          </Link>
                        ) : (
                          <span className="grid h-12 min-w-11 place-items-center content-center text-ink-3">{label}</span>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              {groups.map(({ area, rows }) => (
                <tbody key={area.key}>
                  <tr>
                    <th scope="rowgroup" className={cn(STICKY, "bg-amber-50 py-1.5 text-[13px] font-bold text-amber-900")}>
                      {area.name}
                    </th>
                    <td colSpan={data.days.length} className="bg-amber-50" />
                  </tr>
                  {rows.map((i) => (
                    <tr key={i.id}>
                      <th scope="row" className={cn(STICKY, "border-b border-line bg-surface py-1.5 font-medium")}>
                        <span className="line-clamp-2 leading-tight">{i.name}</span>
                        <span className="block text-[13px] font-normal text-ink-3">{FREQUENCIES[i.frequency].label}</span>
                      </th>
                      {data.days.map((d) => (
                        <td key={d} className={cn("border-b border-line p-1 text-center", isSunday(d) && "bg-ink/[0.03]")}>
                          <Mark value={byDay.get(d)?.cells[i.id]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
              <tfoot>
                <tr className="align-top text-[13px] text-ink-2">
                  <th scope="row" className={cn(STICKY, "bg-canvas py-2.5 font-semibold")}>
                    Iniciales de quien realiza
                  </th>
                  {data.days.map((d) => {
                    const log = byDay.get(d);
                    return (
                      <td key={d} title={log?.workers.join(", ")} className="bg-canvas px-1 py-2.5 text-center leading-tight">
                        {log?.initials.map((x, n) => (
                          <span key={n} className="block">
                            {x}
                          </span>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
        <span className="inline-flex items-center gap-1.5">
          <Mark value /> Realizado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Mark value={false} /> No realizado
        </span>
        <span>Toca un día para abrir su registro</span>
      </p>
    </>
  );
}

const STICKY = "sticky left-0 z-10 w-40 min-w-40 max-w-40 pr-2 pl-4 text-left sm:w-64 sm:min-w-64 sm:max-w-64 sm:pl-5 shadow-[1px_0_0_var(--color-line)]";

function Mark({ value }: { value: boolean | undefined }) {
  if (value === undefined) return null;
  return (
    <span
      role="img"
      aria-label={value ? "Realizado" : "No realizado"}
      className={cn("inline-grid size-7 place-items-center rounded-lg text-white", value ? "bg-brand-500" : "bg-red-600")}
    >
      {value ? <Check className="size-4" strokeWidth={3} /> : <X className="size-4" strokeWidth={3} />}
    </span>
  );
}

function FilterField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <span className="px-1 text-[13px] font-semibold text-ink-2">{label}</span>
      {children}
    </div>
  );
}
