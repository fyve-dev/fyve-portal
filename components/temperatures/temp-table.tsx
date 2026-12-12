import { CircleCheckBig, PowerOff, TriangleAlert } from "lucide-react";
import { formatTemp } from "@/lib/temperatures";
import { cn } from "@/lib/utils";

export type TableReading = {
  key: string;
  name: string;
  location: string;
  range: string;
  temp: number | null;
  outOfService: boolean;
  conforming: boolean;
};

/** Las 8 lecturas de una ronda: equipo, temperatura, rango y estado. Toca una fila para corregirla (en el asistente). */
export function ReadingsTable({ rows, onRow }: { rows: TableReading[]; onRow?: (key: string) => void }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-surface ring-1 ring-ink/[0.09] shadow-[var(--shadow-card)]">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-line bg-canvas/60 text-[13px] font-semibold text-ink-2">
            <th scope="col" className="py-2 pr-2 pl-4 sm:pl-5">
              Equipo
            </th>
            <th scope="col" className="px-2 py-2 text-right">
              Temperatura
            </th>
            <th scope="col" className="px-2 py-2 max-sm:hidden">
              Rango
            </th>
            <th scope="col" className="py-2 pr-4 pl-2 text-right sm:pr-5">
              Estado
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const cells = (
              <>
                <th scope="row" className={cn("pr-2 pl-4 font-normal sm:pl-5", onRow ? "py-0.5" : "py-1.5")}>
                  {onRow ? (
                    // Botón real: también se corrige con teclado o lector de pantalla (la fila entera responde al toque).
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRow(r.key);
                      }}
                      aria-label={`Corregir la temperatura de ${r.name}`}
                      className="min-h-11 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                    >
                      <span className="font-semibold text-brand-700">{r.name}</span>{" "}
                      <span className="text-[13px] text-ink-3 max-sm:block">{r.location}</span>
                    </button>
                  ) : (
                    <>
                      <span className="font-semibold">{r.name}</span> <span className="text-[13px] text-ink-3 max-sm:block">{r.location}</span>
                    </>
                  )}
                </th>
                <td className={cn("px-2 py-2 text-right text-xl font-semibold tabular-nums", !r.conforming && "text-red-700")}>
                  {r.outOfService ? (
                    <span className="text-[15px] font-medium text-ink-2">Fuera de servicio</span>
                  ) : r.temp === null ? (
                    "—"
                  ) : (
                    formatTemp(r.temp)
                  )}
                </td>
                <td className="px-2 py-2 text-[15px] text-ink-2 max-sm:hidden">{r.range}</td>
                <td className="py-2 pr-4 pl-2 text-right sm:pr-5">
                  <StatusPill conforming={r.conforming} outOfService={r.outOfService} />
                </td>
              </>
            );
            return onRow ? (
              <tr key={r.key} onClick={() => onRow(r.key)} className="h-12 cursor-pointer hover:bg-canvas/70 active:bg-canvas">
                {cells}
              </tr>
            ) : (
              <tr key={r.key} className="h-12">
                {cells}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function StatusPill({ conforming, outOfService }: { conforming: boolean; outOfService: boolean }) {
  if (conforming)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[13px] font-semibold text-brand-700 ring-1 ring-brand-200">
        <CircleCheckBig className="size-4" /> En rango
      </span>
    );
  if (outOfService)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[13px] font-semibold text-amber-800 ring-1 ring-amber-200">
        <PowerOff className="size-4" /> Sin lectura
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[13px] font-semibold text-red-700 ring-1 ring-red-200">
      <TriangleAlert className="size-4" /> Fuera de rango
    </span>
  );
}
