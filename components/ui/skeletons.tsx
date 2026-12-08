import { Card, Skeleton } from "./card";

/** Encabezado de página en carga: mismas alturas que PageHeader para evitar saltos. */
export function HeaderSkeleton({ action = true, back = false }: { action?: boolean; back?: boolean }) {
  return (
    <div className="mb-6">
      {back && <Skeleton className="mb-5 h-4 w-40" />}
      <div className="flex items-end justify-between gap-4">
        <div className="grid gap-2.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-8 w-72 max-w-[70vw]" />
        </div>
        {action && <Skeleton className="h-9 w-40 rounded-[10px]" />}
      </div>
    </div>
  );
}

/** Lista en tarjeta: icono + dos líneas por fila. */
export function ListSkeleton({ rows = 6, toolbar = false }: { rows?: number; toolbar?: boolean }) {
  return (
    <Card className="overflow-hidden" aria-busy="true">
      {toolbar && (
        <div className="flex gap-2 border-b border-line p-3">
          <Skeleton className="h-9 flex-1 rounded-[10px]" />
          <Skeleton className="h-9 w-36 rounded-[10px]" />
          <Skeleton className="h-9 w-44 rounded-[10px]" />
        </div>
      )}
      <div className="divide-y divide-line">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5">
            <Skeleton className="size-6 shrink-0 rounded-md" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-4" style={{ width: `${55 - ((i * 13) % 25)}%` }} />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
