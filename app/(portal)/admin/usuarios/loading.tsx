import { HeaderSkeleton, ListSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando usuarios">
      <HeaderSkeleton />
      <ListSkeleton rows={5} />
    </div>
  );
}
