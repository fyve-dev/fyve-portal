"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SegmentOption<T extends string> = { value: T; label: ReactNode; icon?: ReactNode };

/**
 * Control segmentado (iPadOS): para elegir entre pocas opciones (≤ 5) con un toque,
 * en lugar de un menú desplegable. La píldora seleccionada se desliza a su lugar.
 * Accesible como radiogroup: flechas izquierda/derecha cambian la selección.
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = "md",
  className,
  "aria-label": ariaLabel,
  fullWidth = false,
  disabled = false,
  name,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  size?: "md" | "lg";
  className?: string;
  "aria-label": string;
  fullWidth?: boolean;
  disabled?: boolean;
  /** Si se da, envía el valor en formularios nativos (FormData). */
  name?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  // Mide el segmento activo para posicionar la píldora (y al cambiar de tamaño).
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const el = list.querySelector<HTMLElement>('[aria-checked="true"]');
      setPill(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    return () => ro.disconnect();
  }, [value, options.length]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (disabled || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.value === value);
    const next = options[(i + (e.key === "ArrowRight" ? 1 : -1) + options.length) % options.length];
    onChange(next.value);
    listRef.current?.querySelector<HTMLElement>(`[data-value="${next.value}"]`)?.focus();
  };

  return (
    <div
      ref={listRef}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
      className={cn(
        "chrome relative isolate inline-flex rounded-xl bg-ink/[0.06] p-1",
        fullWidth && "flex w-full",
        disabled && "opacity-50",
        className,
      )}
    >
      {name && <input type="hidden" name={name} value={value} />}
      {pill && (
        <span
          aria-hidden
          className="segmented-pill absolute inset-y-1 left-0 -z-10 rounded-[9px] bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.12),0_1px_1px_rgb(0_0_0/0.04)] transition-[transform,width] duration-300 ease-[var(--ease-out-quint)]"
          style={{ width: pill.w, transform: `translateX(${pill.x}px)` }}
        />
      )}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            data-value={o.value}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "pressable inline-flex min-w-0 items-center justify-center gap-2 rounded-[9px] px-3 font-medium whitespace-nowrap sm:px-4",
              "[&_svg]:size-5 [&_svg]:shrink-0",
              size === "lg" ? "h-12 text-[17px]" : "h-11 text-base",
              fullWidth && "flex-1",
              selected ? "text-ink" : "text-ink-2 hover:text-ink",
              // Sin medir aún (primer render): fondo directo para no parpadear.
              selected && !pill && "bg-surface shadow-sm",
            )}
          >
            {o.icon}
            <span className="truncate">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
