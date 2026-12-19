"use client";

import type { ReactNode } from "react";
import { MEASURES, type MeasureKey, type UnitScale } from "@/lib/chemicals";
import { cn } from "@/lib/utils";
import { ui } from "@/components/entries/entry-steps";
import { applyKey, NumericKeypad } from "@/components/ui/numeric-keypad";
import { SegmentedControl } from "@/components/ui/segmented";

/** Cantidad con teclado en pantalla y cambio de unidad (ml/L, g/kg). `children` = resultado bajo el número. */
export function AmountInput({
  measure,
  scale,
  value,
  onScale,
  onValue,
  onNext,
  label,
  children,
}: {
  measure: MeasureKey;
  scale: UnitScale;
  value: string;
  onScale: (s: UnitScale) => void;
  onValue: (v: string) => void;
  onNext?: () => void;
  label: string;
  children?: ReactNode;
}) {
  const m = MEASURES[measure];
  const decimals = scale === "big" ? 3 : 0;
  const unit = scale === "big" ? m.big : m.base;

  /** Teclado físico: solo números y un punto. */
  const sanitize = (raw: string) => {
    const [int, ...rest] = raw.replace(/,/g, ".").replace(/[^\d.]/g, "").split(".");
    return rest.length && decimals ? `${int.slice(0, 8)}.${rest.join("").slice(0, decimals)}` : int.slice(0, 8);
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section aria-label={label} className={cn(ui.group, "flex flex-col")}>
        <div className="p-4 pb-0">
          <SegmentedControl
            aria-label="Unidad"
            size="lg"
            fullWidth
            className="max-sm:[&_button]:px-1.5"
            value={scale}
            onChange={(s) => {
              // 1.5 L no es 1.5 ml: al pasar a la unidad chica se quitan los decimales.
              if (s === "base") onValue(value.split(".")[0]);
              onScale(s);
            }}
            options={[
              { value: "base", label: measure === "ML" ? "Mililitros (ml)" : "Gramos (g)" },
              { value: "big", label: measure === "ML" ? "Litros (L)" : "Kilos (kg)" },
            ]}
          />
        </div>
        <label className="flex min-h-24 flex-1 cursor-text items-baseline gap-2 px-4 py-4">
          <input
            data-autofocus
            // Sin teclado del sistema: escribe el de la pantalla (o el físico en computadora).
            inputMode="none"
            autoComplete="off"
            aria-label={`${label} en ${unit}`}
            value={value}
            placeholder="0"
            onChange={(e) => onValue(sanitize(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && onNext) {
                e.preventDefault();
                onNext();
              }
            }}
            className="num-display w-full min-w-0 self-center bg-transparent text-right text-[44px] leading-none font-bold caret-brand-500 placeholder:text-ink-3/50 focus:outline-none"
          />
          <span className="w-9 shrink-0 self-center text-2xl font-semibold text-ink-3">{unit}</span>
        </label>
        {children && <div className="border-t border-line bg-canvas px-4 py-3">{children}</div>}
      </section>
      <section aria-label="Teclado" className={cn(ui.group, "bg-[hsl(240_6%_95%)] p-2")}>
        <NumericKeypad
          allowDecimal={decimals > 0}
          onKey={(k) => onValue(applyKey(value, k, decimals))}
          onBackspace={() => onValue(value.slice(0, -1))}
          onNext={onNext}
          nextLabel={<span className="text-[15px]">Siguiente</span>}
        />
      </section>
    </div>
  );
}
