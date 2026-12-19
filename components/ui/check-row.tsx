"use client";

import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Fila de lista agrupada con un punto a revisar y Sí / No grandes (44 px). null = sin responder. */
export function CheckRow({ label, hint, value, onAnswer }: { label: string; hint?: ReactNode; value: boolean | null; onAnswer: (ok: boolean) => void }) {
  const choice = (ok: boolean) => {
    const on = value === ok;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => onAnswer(ok)}
        className={cn(
          "pressable inline-flex h-11 w-[4.5rem] items-center justify-center gap-1.5 rounded-[10px] text-[15px] font-semibold transition-colors [&_svg]:size-[18px]",
          on ? (ok ? "bg-brand-500 text-white shadow-sm" : "bg-red-600 text-white shadow-sm") : "text-ink-2 hover:bg-surface/70",
        )}
      >
        {ok ? <Check strokeWidth={3} /> : <X strokeWidth={3} />}
        {ok ? "Sí" : "No"}
      </button>
    );
  };
  return (
    <div className={cn("flex min-h-14 items-center gap-3 px-4 py-1.5", value === false && "bg-red-50/70")}>
      <span className={cn("min-w-0 flex-1 text-[17px]", hint && "leading-tight")}>
        {label}
        {hint && <span className="mt-0.5 block text-[13px] text-ink-3">{hint}</span>}
      </span>
      <div role="radiogroup" aria-label={label} className="flex shrink-0 gap-1 rounded-xl bg-ink/[0.06] p-1">
        {choice(true)}
        {choice(false)}
      </div>
    </div>
  );
}
