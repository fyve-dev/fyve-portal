"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Selector de fecha propio (no el nativo): popover con mes, días de 44 px y atajos Hoy / Ayer.
 * Trabaja con fechas ISO "YYYY-MM-DD" (sin zona horaria) para no correrse un día.
 */

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// México: la semana empieza en domingo.
const WEEKDAYS = ["D", "L", "M", "M", "J", "V", "S"];
const WEEKDAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const pad = (n: number) => String(n).padStart(2, "0");
const toISO = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m: m - 1, d };
};
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const weekday = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).getUTCDay();
const addDays = (iso: string, n: number) => {
  const { y, m, d } = parse(iso);
  const t = new Date(Date.UTC(y, m, d + n));
  return toISO(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
};

/** Hoy en el reloj del dispositivo (solo para decidir qué mes mostrar). */
const todayLocal = () => {
  const t = new Date();
  return toISO(t.getFullYear(), t.getMonth(), t.getDate());
};

const PANEL_H = 440; // alto aproximado del panel, para decidir si abre arriba o abajo

const PANEL_W = 352; // 22rem

export function DatePicker({
  value,
  onChange,
  max,
  min,
  today: currentDay,
  bottomInset = 0,
  label,
  placeholder = "Elegir fecha",
  onClear,
  compact = false,
  formatValue,
  className,
}: {
  /** Fecha ISO, o "" si no hay (solo en filtros). */
  value: string;
  onChange: (iso: string) => void;
  /** Fecha máxima permitida (ISO), p. ej. hoy. */
  max?: string;
  /** Fecha mínima permitida (ISO). */
  min?: string;
  /** Hoy real, independiente del límite del rango. */
  today?: string;
  /** Espacio reservado para una barra fija, solo donde exista. */
  bottomInset?: number;
  label: string;
  /** Texto cuando no hay fecha. */
  placeholder?: string;
  /** Si se da, el panel ofrece "Quitar" para dejar el campo vacío. */
  onClear?: () => void;
  /** Campo de 48 px (barras de filtros) en lugar de 56 px. */
  compact?: boolean;
  /** Texto del campo; por defecto "mié 9 de dic". */
  formatValue?: (iso: string) => string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  // Sale por donde entró: se queda montado mientras corre la animación de salida.
  const [closing, setClosing] = useState(false);
  const [view, setView] = useState(() => parse(value || max || todayLocal()));
  const [placeAbove, setPlaceAbove] = useState(false);
  // Se alinea al borde del campo que deja más espacio (el panel es más ancho que el campo).
  const [alignEnd, setAlignEnd] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 440 });
  const panelId = useId();

  const today = currentDay ?? max;
  const { y, m } = view;
  const isOut = (iso: string) => (!!max && iso > max) || (!!min && iso < min);
  const atMaxMonth = !!max && toISO(y, m, 1) >= toISO(parse(max).y, parse(max).m, 1);
  const atMinMonth = !!min && toISO(y, m, 1) <= toISO(parse(min).y, parse(min).m, 1);

  const show = () => {
    setClosing(false);
    setView(parse(value || max || todayLocal()));
    const r = triggerRef.current?.getBoundingClientRect();
    if (r) {
      const below = window.innerHeight - r.bottom - bottomInset;
      setPlaceAbove(below < PANEL_H && r.top > below);
      setAlignEnd(r.left + PANEL_W > window.innerWidth - 16);
    }
    setOpen(true);
  };
  const close = (refocus = true) => {
    setClosing(true);
    if (refocus) triggerRef.current?.focus();
  };
  const onAnimationEnd = (e: React.AnimationEvent) => {
    if (closing && e.target === e.currentTarget) {
      setOpen(false);
      setClosing(false);
    }
  };
  const pick = (iso: string) => {
    if (isOut(iso)) return;
    onChange(iso);
    close();
  };
  const shiftMonth = (delta: number) => {
    const t = new Date(Date.UTC(y, m + delta, 1));
    setView({ y: t.getUTCFullYear(), m: t.getUTCMonth(), d: 1 });
  };

  // Cierra al tocar fuera o con Escape.
  useEffect(() => {
    if (!open || closing) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, closing]);

  // Al abrir, el foco va al día elegido (teclado y lectores de pantalla).
  useLayoutEffect(() => {
    if (open) rootRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"], [data-today]')?.focus({ preventScroll: true });
  }, [open]);

  // Mide el mes real (4–6 semanas) y mantiene todo el panel dentro de la pantalla.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      const root = rootRef.current?.getBoundingClientRect();
      const panel = panelRef.current;
      if (!anchor || !root || !panel) return;
      const edge = 16;
      const bottom = window.innerHeight - bottomInset - edge;
      const height = Math.min(panel.scrollHeight, bottom - edge);
      const below = bottom - anchor.bottom - 8;
      const above = anchor.top - edge - 8;
      const up = below < height && above > below;
      const top = Math.max(edge, Math.min(up ? anchor.top - height - 8 : anchor.bottom + 8, bottom - height));
      const left = Math.max(edge, Math.min(anchor.left, window.innerWidth - panel.offsetWidth - edge));
      setPlaceAbove(up);
      setPosition({ top: top - root.top, left: left - root.left, maxHeight: bottom - edge });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, y, m, bottomInset]);

  const first = weekday(y, m, 1);
  const total = daysIn(y, m);
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  /** Flechas del teclado: mueven el día con foco (computadora). */
  const onGridKey = (e: React.KeyboardEvent, iso: string) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = addDays(iso, step);
    if (isOut(next)) return;
    const target = () => rootRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${next}"]`);
    const p = parse(next);
    if (p.y === y && p.m === m) target()?.focus();
    else {
      // Otro mes: se enfoca cuando ya se pintó.
      setView(p);
      requestAnimationFrame(() => target()?.focus());
    }
  };

  const fmt =
    formatValue ??
    ((iso: string) => {
      const p = parse(iso);
      return `${WEEKDAY_NAMES[weekday(p.y, p.m, p.d)].slice(0, 3)} ${p.d} de ${MONTHS[p.m].slice(0, 3)}`;
    });
  const yesterday = today ? addDays(today, -1) : undefined;

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${label}: ${value ? fmt(value) : placeholder}`}
        aria-haspopup="dialog"
        aria-expanded={open && !closing}
        aria-controls={open ? panelId : undefined}
        // Interrumpible: tocar el campo mientras se cierra lo vuelve a abrir.
        onClick={() => (open && !closing ? close() : show())}
        className={cn(
          "pressable flex w-full items-center gap-3 rounded-xl bg-surface text-left shadow-[inset_0_1px_2px_rgb(0_0_0/0.05)] ring-inset",
          compact ? "h-12 px-3.5" : "h-14 px-4",
          open ? "ring-2 ring-brand-500" : "ring-1 ring-ink/[0.16] hover:ring-ink/30",
        )}
      >
        <CalendarDays className="size-5 shrink-0 text-brand-600" />
        <span className={cn("min-w-0 flex-1 truncate text-[17px]", value ? "font-semibold" : "text-ink-3")}>{value ? fmt(value) : placeholder}</span>
        {value && value === today && <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-[13px] font-semibold text-brand-700">Hoy</span>}
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={`Elegir ${label.toLowerCase()}`}
          data-place={placeAbove ? "up" : "down"}
          data-closing={closing || undefined}
          onAnimationEnd={onAnimationEnd}
          style={position}
          className={cn(
            "date-pop absolute z-40 w-[min(22rem,calc(100vw-2.5rem))] overflow-y-auto rounded-2xl bg-surface p-3 shadow-[var(--shadow-pop)] ring-1 ring-ink/10",
            placeAbove ? (alignEnd ? "origin-bottom-right" : "origin-bottom-left") : alignEnd ? "origin-top-right" : "origin-top-left",
          )}
        >
          {/* Mes */}
          <div className="mb-1 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={() => shiftMonth(-1)}
              disabled={atMinMonth}
              className="pressable grid size-11 place-items-center rounded-full text-brand-700 hover:bg-brand-50 active:bg-brand-100 disabled:text-ink-3/40 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="size-6" />
            </button>
            <div className="text-[17px] font-semibold capitalize" aria-live="polite">
              {MONTHS[m]} {y}
            </div>
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={() => shiftMonth(1)}
              disabled={atMaxMonth}
              className="pressable grid size-11 place-items-center rounded-full text-brand-700 hover:bg-brand-50 active:bg-brand-100 disabled:text-ink-3/40 disabled:hover:bg-transparent"
            >
              <ChevronRight className="size-6" />
            </button>
          </div>

          {/* Días */}
          <div role="grid" aria-label={`${MONTHS[m]} ${y}`} className="grid grid-cols-7 gap-y-1">
            {WEEKDAYS.map((w, i) => (
              <div key={i} role="columnheader" aria-label={WEEKDAY_NAMES[i]} className="grid h-7 place-items-center text-[13px] font-semibold text-ink-3">
                {w}
              </div>
            ))}
            {cells.map((d, i) => {
              if (!d) return <div key={`e${i}`} />;
              const iso = toISO(y, m, d);
              const selected = iso === value;
              const isToday = iso === today;
              const disabled = isOut(iso);
              return (
                <button
                  key={iso}
                  type="button"
                  data-iso={iso}
                  data-today={isToday || undefined}
                  aria-pressed={selected}
                  aria-label={`${WEEKDAY_NAMES[weekday(y, m, d)]} ${d} de ${MONTHS[m]} de ${y}${isToday ? ", hoy" : ""}`}
                  disabled={disabled}
                  tabIndex={selected || (isToday && !value) || (!value && !today && d === 1) ? 0 : -1}
                  onClick={() => pick(iso)}
                  onKeyDown={(e) => onGridKey(e, iso)}
                  className={cn(
                    "pressable mx-auto grid size-11 place-items-center rounded-full text-[17px] tabular-nums transition-colors",
                    selected
                      ? "bg-brand-500 font-semibold text-white shadow-sm"
                      : isToday
                        ? "font-semibold text-brand-700 ring-2 ring-brand-500/60 ring-inset hover:bg-brand-50"
                        : disabled
                          ? "text-ink-3/35"
                          : "text-ink hover:bg-ink/[0.06] active:bg-ink/10",
                  )}
                >
                  {d}
                </button>
              );
            })}
          </div>

          {/* Atajos */}
          {today && (
            <div className={cn("mt-3 grid gap-2 border-t border-line pt-3", onClear ? "grid-cols-3" : "grid-cols-2")}>
              <button
                type="button"
                onClick={() => pick(today)}
                disabled={isOut(today)}
                className={cn(
                  "pressable h-11 rounded-xl text-[15px] font-semibold",
                  value === today ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100",
                  "disabled:opacity-40",
                )}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => yesterday && pick(yesterday)}
                disabled={!yesterday || isOut(yesterday)}
                className={cn(
                  "pressable h-11 rounded-xl text-[15px] font-semibold",
                  value === yesterday ? "bg-brand-500 text-white" : "bg-ink/[0.05] text-ink-2 hover:bg-ink/[0.08]",
                  "disabled:opacity-40",
                )}
              >
                Ayer
              </button>
              {onClear && (
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    close();
                  }}
                  disabled={!value}
                  className="pressable h-11 rounded-xl bg-ink/[0.05] text-[15px] font-semibold text-red-600 hover:bg-ink/[0.08] disabled:text-ink-3/50"
                >
                  Quitar
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
