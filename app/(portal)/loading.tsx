import { Skeleton } from "@/components/ui/card";
import { HeaderSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando">
      <HeaderSkeleton action={false} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="h-[76px] rounded-[var(--radius-card)]" />
        ))}
      </div>
    </div>
  );
}
