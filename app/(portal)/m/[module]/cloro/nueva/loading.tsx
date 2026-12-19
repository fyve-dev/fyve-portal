import { Skeleton } from "@/components/ui/card";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando formulario" className="mx-auto w-full max-w-5xl">
      <Skeleton className="mb-3 h-11 w-36 rounded-full" />
      <Skeleton className="mb-5 h-9 w-56" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-4">
          <Skeleton className="h-20 rounded-2xl" />
          <div className="grid grid-cols-3 gap-2.5">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-24 rounded-2xl" />
            ))}
          </div>
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
