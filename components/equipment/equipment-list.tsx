"use client";

import { CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, List, Wrench, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { formatISODate } from "@/lib/entries";
import {
  compliance,
  EMPTY_EQUIPMENT_FILTERS,
  EQUIPMENT_FORMAT,
  EQUIPMENT_STATUS,
  equipmentFiltersToSearch,
  type EquipmentFilters,
  type EquipmentStatusKey,
} from "@/lib/equipment";
import { FREQUENCIES, isSunday, type FrequencyKey } from "@/lib/frequency";
import { longDate, monthLabel, monthOf, shiftMonth } from "@/lib/temperatures";
import { cn, normalize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchBar } from "@/components/ui/search-bar";
import { SegmentedControl } from "@/components/ui/segmented";
import { Spinner } from "@/components/ui/spinner";

export type EquipmentRow = { id: string; folio: number; date: string; recorder: string; failures: string[]; voided: boolean };
export type EquipmentToday = { logId: string | null; failures: number; pending: number; overdue: number };
export type EquipmentMonth = {
  month: string;
  days: string[];
  /** Primer registro: los días anteriores no cuentan como faltantes. */
  since: string | null;
  items: { id: string; name: string; frequency: FrequencyKey }[];
  logs: { id: string; date: string; initials: string; recorder: string; cells: Record<string, boolean> }[];
};

export function EquipmentList({
  base,
  rows,
  total,
  truncated,
  filters,
  month,
  today,
  todayCard,
  canSubmit,
}: {
  base: string;
  rows: EquipmentRow[];
  total: number;
  truncated: boolean;
  filters: EquipmentFilters;
  month: EquipmentMonth | null;
  today: string;
  todayCard: EquipmentToday;
  canSubmit: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const [requested, setRequested] = useState<EquipmentFilters | null>(null);
  const f = pending && requested ? requested : filters;

  const apply = (patch: Partial<EquipmentFilters>) => {
    const next = { ...f, ...patch };
    setRequested(next);
    const qs = equipmentFiltersToSearch(next);
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
  };

  const filtered = useMemo(() => {
    const nq = normalize(q.trim());
    if (!nq) return rows;
    return rows.filter((r) =>
      normalize(`${r.recorder} ${EQUIPMENT_FORMAT} #${r.folio} ${r.failures.join(" ")} ${formatISODate(r.date, { weekday: "long", day: "numeric", month: "long" })}`).includes(nq),
    );
  }, [rows, q]);

  const anything = !!(f.from || f.to || f.status !== "all" || query.trim());

  return (
    <>
      <TodayLink base={base} card={todayCard} today={today} canSubmit={canSubmit} />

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
        <MonthView base={base} data={month} today={today} pending={pending} onMonth={(m) => apply({ month: m })} />
      ) : (
        <>
          <Card className="mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <SearchBar value={query} onChange={setQuery} placeholder="Buscar persona, equipo con falla o folio" aria-label="Buscar registros" className="min-w-[min(100%,18rem)] flex-1" />
              {anything && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    apply({ ...EMPTY_EQUIPMENT_FILTERS, view: f.view });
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
                  className="max-sm:[&_button]:flex-auto max-sm:[&_button]:px-2"
                  value={f.status}
                  onChange={(status) => apply({ status })}
                  options={(Object.keys(EQUIPMENT_STATUS) as EquipmentStatusKey[]).map((k) => ({ value: k, label: EQUIPMENT_STATUS[k] }))}
                />
              </FilterField>
            </div>
          </Card>

          <Card className={cn("overflow-hidden transition-opacity", pending && "opacity-60")}>
            {filtered.length === 0 ? (
              <EmptyState icon={<ClipboardList />} title={anything ? "Sin registros con estos filtros" : "Aún no hay registros"}>
                {anything ? "Cambia o quita algún filtro para ver más registros." : "Cuando se registre la primera inspección aparecerá aquí."}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {filtered.map((r) => (
                  <li key={r.id}>
                    <Link href={`${base}/${r.id}`} className="flex min-h-20 items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-canvas/70 active:bg-canvas sm:px-5">
                      <DayBadge iso={r.date} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("font-semibold", r.voided && "text-ink-3 line-through")}>{longDate(r.date)}</span>
                          {r.voided ? (
                            <Badge tone="neutral">Anulado</Badge>
                          ) : r.failures.length > 0 ? (
                            <Badge tone="red">{r.failures.length} con falla</Badge>
                          ) : (
                            <Badge tone="green">Todo funciona bien</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-sm text-ink-3 tabular-nums">
                          {EQUIPMENT_FORMAT} #{r.folio} · Revisó {r.recorder}
                          {r.failures.length > 0 && ` · ${r.failures.join(", ")}`}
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

/** Estado de hoy: lleva al registro o directo a llenarlo. */
function TodayLink({ base, card: c, today, canSubmit }: { base: string; card: EquipmentToday; today: string; canSubmit: boolean }) {
  const body = (
    <Card className="flex items-center gap-4 p-4 sm:p-5">
      <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl", c.logId ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-600")}>
        {c.logId ? <Check className="size-7" strokeWidth={3} /> : <Wrench className="size-7" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] text-ink-3">Hoy · {longDate(today).toLowerCase()}</span>
        <span className="block text-[17px] leading-tight font-semibold">{c.logId ? "Inspección registrada" : isSunday(today) ? "Sin registrar (domingo)" : "Falta la inspección"}</span>
        {(c.failures > 0 || c.pending > 0) && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {c.failures > 0 && <Badge tone="red">{c.failures} con falla</Badge>}
            {c.overdue > 0 && (
              <Badge tone="amber">
                {c.overdue} {c.overdue === 1 ? "atrasado" : "atrasados"}
              </Badge>
            )}
            {c.pending - c.overdue > 0 && <Badge>{c.pending - c.overdue} por revisar</Badge>}
          </span>
        )}
      </span>
      {(c.logId || canSubmit) && <ChevronRight className="size-5 shrink-0 text-ink-3" />}
    </Card>
  );
  const href = c.logId ? `${base}/${c.logId}` : canSubmit ? `${base}/nueva` : null;
  return (
    <div className="mb-6">
      {href ? (
        <Link href={href} className="pressable block rounded-[var(--radius-card)]">
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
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

function MonthView({ base, data, today, pending, onMonth }: { base: string; data: EquipmentMonth; today: string; pending: boolean; onMonth: (m: string) => void }) {
  const isCurrent = data.month === monthOf(today);
  const byDay = new Map(data.logs.map((l) => [l.date, l]));
  const workdays = data.days.filter((d) => d <= today && !isSunday(d) && !!data.since && d >= data.since);
  const captured = workdays.filter((d) => byDay.has(d)).length;

  // En el mes en curso abre en los días más recientes (como seguir la hoja del día).
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const last = isCurrent ? el.querySelector<HTMLElement>(`[data-day="${today}"]`) : null;
    el.scrollLeft = last ? last.offsetLeft + last.offsetWidth - el.clientWidth : 0;
  }, [data.month, isCurrent, today]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button size="icon" variant="secondary" aria-label="Mes anterior" onClick={() => onMonth(shiftMonth(data.month, -1))}>
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center sm:flex-none sm:text-left">
          <div className="text-[13px] font-medium text-ink-3">{EQUIPMENT_FORMAT}</div>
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
        {data.items.length === 0 ? (
          <EmptyState icon={<CalendarDays />} title="Sin registros este mes">
            Usa las flechas para ver otro mes.
          </EmptyState>
        ) : (
          <div ref={scroller} className="relative max-h-[calc(100dvh-7rem)] overflow-auto overscroll-x-contain">
            <table className="border-separate border-spacing-0 text-left text-[15px]">
              <thead className="sticky top-0 z-20">
                <tr className="text-[13px] font-semibold text-ink-2">
                  <th scope="col" className={cn(STICKY, "border-b border-line bg-canvas py-1")}>
                    Equipo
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
              <tbody>
                {data.items.map((i) => (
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
              <tfoot className="text-[13px] text-ink-2">
                <tr>
                  <th scope="row" className={cn(STICKY, "border-b border-line bg-canvas py-2.5 font-semibold")}>
                    Cumplimiento
                  </th>
                  {data.days.map((d) => {
                    const log = byDay.get(d);
                    const pct = log ? compliance(Object.values(log.cells)) : null;
                    return (
                      <td key={d} className={cn("border-b border-line bg-canvas px-1 py-2.5 text-center font-semibold tabular-nums", pct !== null && pct < 100 && "text-red-700")}>
                        {pct !== null && `${pct}%`}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <th scope="row" className={cn(STICKY, "bg-canvas py-2.5 font-semibold")}>
                    Iniciales de quien revisó
                  </th>
                  {data.days.map((d) => {
                    const log = byDay.get(d);
                    return (
                      <td key={d} title={log?.recorder} className="bg-canvas px-1 py-2.5 text-center">
                        {log?.initials}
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
          <Mark value /> Funciona bien
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Mark value={false} /> Con falla
        </span>
        <span>Cumplimiento: los que funcionan bien entre los revisados</span>
        <span>Toca un día para abrir su registro</span>
      </p>
    </>
  );
}

const STICKY = "sticky left-0 z-10 w-40 min-w-40 max-w-40 pr-2 pl-4 text-left sm:w-64 sm:min-w-64 sm:max-w-64 sm:pl-5 shadow-[1px_0_0_var(--color-line)]";

function Mark({ value }: { value: boolean | undefined }) {
  if (value === undefined) return null;
  return (
    <span role="img" aria-label={value ? "Funciona bien" : "Con falla"} className={cn("inline-grid size-7 place-items-center rounded-lg text-white", value ? "bg-brand-500" : "bg-red-600")}>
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
