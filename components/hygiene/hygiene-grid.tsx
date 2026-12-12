import { Check, ChevronRight, X } from "lucide-react";
import { CRITERIA, CRITERIA_KEYS, type CriterionKey } from "@/lib/hygiene";
import { cn } from "@/lib/utils";

export type GridRow = {
  id: string;
  name: string;
  /** null = sin responder (solo en el asistente). */
  checks: Record<CriterionKey, boolean | null>;
};

/** Marca ✔ / ✕ de una casilla, como en el formato en papel. */
export function Mark({ value, className }: { value: boolean | null; className?: string }) {
  if (value == null) return <span aria-label="Sin responder" className={cn("mx-auto block size-7 rounded-lg bg-ink/[0.06]", className)} />;
  return value ? (
    <span aria-label="Aceptable" className={cn("mx-auto grid size-7 place-items-center rounded-lg bg-brand-500 text-white", className)}>
      <Check className="size-4" strokeWidth={3} />
    </span>
  ) : (
    <span aria-label="Deficiente" className={cn("mx-auto grid size-7 place-items-center rounded-lg bg-red-600 text-white", className)}>
      <X className="size-4" strokeWidth={3} />
    </span>
  );
}

/**
 * La revisión de un día como en el Excel: una fila por trabajador y una columna por rubro.
 * Con `onRow`, cada fila es tocable (para volver a revisar a ese trabajador).
 */
export function HygieneGrid({ rows, onRow }: { rows: GridRow[]; onRow?: (index: number) => void }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-surface ring-1 ring-ink/[0.09] shadow-[var(--shadow-card)]">
      <table className="w-full min-w-[34rem] border-collapse text-left">
        <thead>
          <tr className="border-b border-line bg-canvas/60 text-[13px] font-semibold text-ink-2">
            <th scope="col" className="sticky left-0 bg-canvas py-2.5 pr-2 pl-4 sm:pl-5">
              Trabajador
            </th>
            {CRITERIA_KEYS.map((k) => (
              <th key={k} scope="col" title={CRITERIA[k].label} className="px-1 py-2.5 text-center">
                {CRITERIA[k].short}
              </th>
            ))}
            {onRow && <th aria-hidden className="w-8" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => {
            const bad = CRITERIA_KEYS.some((k) => r.checks[k] === false);
            return (
              <tr
                key={r.id}
                onClick={onRow ? () => onRow(i) : undefined}
                className={cn(bad && "bg-red-50/60", onRow && "cursor-pointer transition-colors hover:bg-canvas/70 active:bg-canvas")}
              >
                <th scope="row" className={cn("sticky left-0 h-12 max-w-56 truncate py-1.5 pr-2 pl-4 font-medium sm:pl-5", bad ? "bg-red-50" : "bg-surface")}>
                  {onRow ? (
                    <button type="button" className="w-full truncate text-left" aria-label={`Revisar de nuevo a ${r.name}`}>
                      {r.name}
                    </button>
                  ) : (
                    r.name
                  )}
                </th>
                {CRITERIA_KEYS.map((k) => (
                  <td key={k} className="px-1 py-1.5 text-center">
                    <Mark value={r.checks[k]} />
                  </td>
                ))}
                {onRow && (
                  <td className="pr-3 text-ink-3">
                    <ChevronRight className="size-5" />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Leyenda de los encabezados cortos. */
export function CriteriaLegend() {
  return (
    <p className="text-[13px] leading-relaxed text-ink-3">
      {CRITERIA_KEYS.map((k, i) => (
        <span key={k}>
          <strong className="font-semibold text-ink-2">{CRITERIA[k].short}</strong>: {CRITERIA[k].label}
          {i < CRITERIA_KEYS.length - 1 ? " · " : ""}
        </span>
      ))}
    </p>
  );
}
