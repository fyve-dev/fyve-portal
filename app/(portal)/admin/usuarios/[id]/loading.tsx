import { Card, Skeleton } from "@/components/ui/card";
import { HeaderSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando usuario">
      <HeaderSkeleton back action={false} />
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem] lg:items-start">
        <Card className="grid gap-3 p-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-6" />
          ))}
        </Card>
        <Card className="grid gap-4 p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-10 rounded-[10px]" />
          <Skeleton className="h-10 rounded-[10px]" />
          <Skeleton className="h-10 rounded-[10px]" />
        </Card>
      </div>
    </div>
  );
}
