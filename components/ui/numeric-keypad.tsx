"use client";

import { ChevronRight, Delete } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Teclado numérico en pantalla. El iPad no tiene teclado "solo números" (inputMode="decimal"
 * muestra el teclado completo), así que los campos numéricos de los registros usan este.
 * Teclas de 56 px; responde al tocar (pointerdown) para que se sienta inmediato.
 */
export function NumericKeypad({
  onKey,
  onBackspace,
  onNext,
  nextLabel = "Siguiente",
  allowDecimal = true,
  allowNegative = false,
  className,
}: {
  onKey: (key: string) => void;
  onBackspace: () => void;
  onNext?: () => void;
  nextLabel?: ReactNode;
  allowDecimal?: boolean;
  /** Agrega la tecla ± (temperaturas bajo cero). */
  allowNegative?: boolean;
  className?: string;
}) {
  const key = (
    label: ReactNode,
    action: () => void,
    opts: { aria?: string; tone?: "plain" | "muted" | "brand"; disabled?: boolean; className?: string } = {},
  ) => (
    <button
      type="button"
      aria-label={opts.aria}
      disabled={opts.disabled}
      // Evita que el botón robe el foco del campo activo.
      onPointerDown={(e) => e.preventDefault()}
      onClick={action}
      className={cn(
        "pressable flex min-h-[3.25rem] w-full items-center justify-center gap-1 rounded-xl text-[24px] font-medium tabular-nums select-none disabled:opacity-35",
        opts.tone === "brand"
          ? "flex-col bg-brand-500 text-[17px] font-semibold text-white shadow-sm active:bg-brand-700"
          : opts.tone === "muted"
            ? "bg-ink/[0.09] text-ink active:bg-ink/15"
            : "bg-surface text-ink shadow-[0_1px_0_rgb(0_0_0/0.12)] active:bg-ink/[0.06]",
        opts.className,
      )}
    >
      {label}
    </button>
  );

  // Distribución de calculadora: 4 filas, la tecla "siguiente" alta a la derecha.
  return (
    <div className={cn("grid grid-cols-4 gap-2", className)} role="group" aria-label="Teclado numérico">
      {key("1", () => onKey("1"))}
      {key("2", () => onKey("2"))}
      {key("3", () => onKey("3"))}
      {key(<Delete className="size-6" />, onBackspace, { aria: "Borrar", tone: "muted" })}
      {key("4", () => onKey("4"))}
      {key("5", () => onKey("5"))}
      {key("6", () => onKey("6"))}
      {onNext ? (
        key(
          <>
            <ChevronRight className="size-6" />
            {nextLabel}
          </>,
          onNext,
          { tone: "brand", className: "row-span-3 h-full" },
        )
      ) : (
        <span className="row-span-3" />
      )}
      {key("7", () => onKey("7"))}
      {key("8", () => onKey("8"))}
      {key("9", () => onKey("9"))}
      {allowNegative && key("±", () => onKey("-"), { aria: "Cambiar signo", tone: "muted" })}
      {key("0", () => onKey("0"), { className: allowNegative ? undefined : "col-span-2" })}
      {key(".", () => onKey("."), { disabled: !allowDecimal, aria: "Punto decimal" })}
    </div>
  );
}

/** Aplica una tecla a un texto numérico, respetando el máximo de decimales. */
export function applyKey(current: string, key: string, maxDecimals: number): string {
  // "-" cambia el signo (solo lo manda el teclado con allowNegative).
  if (key === "-") return current.startsWith("-") ? current.slice(1) : `-${current}`;
  if (current.startsWith("-")) {
    const rest = applyKey(current.slice(1), key, maxDecimals);
    return `-${rest}`;
  }
  if (key === ".") {
    if (maxDecimals === 0 || current.includes(".")) return current;
    return (current || "0") + ".";
  }
  const [int, dec] = current.split(".");
  if (dec !== undefined && dec.length >= maxDecimals) return current;
  if (dec === undefined && int.replace(/^0+/, "").length >= 9) return current;
  if (current === "0") return key; // sin ceros a la izquierda
  return current + key;
}
