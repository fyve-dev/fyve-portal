import { Card, Skeleton } from "@/components/ui/card";
import { HeaderSkeleton, ListSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando documento">
      <HeaderSkeleton back />
      <Card className="mb-8 flex items-center gap-4 p-5">
        <Skeleton className="size-9 rounded-lg" />
        <div className="grid flex-1 gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <Skeleton className="h-9 w-48 rounded-[10px]" />
      </Card>
      <Skeleton className="mb-3 h-6 w-48" />
      <ListSkeleton rows={3} />
    </div>
  );
}
