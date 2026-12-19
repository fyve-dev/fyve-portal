import { Skeleton } from "@/components/ui/card";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando formulario" className="mx-auto w-full max-w-5xl">
      <Skeleton className="mb-4 h-11 w-64 rounded-full" />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 sm:gap-4">
        <Skeleton className="h-14 rounded-xl" />
        <Skeleton className="h-14 rounded-2xl" />
      </div>
      <div className="grid gap-2 md:grid-cols-2 md:gap-4">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
