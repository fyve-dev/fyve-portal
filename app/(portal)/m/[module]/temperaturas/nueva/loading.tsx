import { Skeleton } from "@/components/ui/card";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando formulario">
      <Skeleton className="mb-3 h-11 w-36 rounded-full" />
      <Skeleton className="mb-2 h-4 w-40" />
      <Skeleton className="mb-4 h-9 w-56" />
      <Skeleton className="mb-8 h-1.5 w-full rounded-full" />
      <div className="mx-auto grid max-w-xl gap-6">
        <Skeleton className="h-14 rounded-xl" />
        <Skeleton className="mx-auto h-12 w-56 rounded-full" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-16 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </div>
        <Skeleton className="h-14 rounded-2xl" />
      </div>
    </div>
  );
}
