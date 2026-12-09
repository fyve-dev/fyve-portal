import { Skeleton } from "@/components/ui/card";
import { HeaderSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando">
      <HeaderSkeleton action={false} />
      <Skeleton className="mb-6 h-14 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-[var(--radius-card)]" />
        ))}
      </div>
    </div>
  );
}
