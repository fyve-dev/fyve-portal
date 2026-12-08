import { HeaderSkeleton, ListSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando bitácora">
      <HeaderSkeleton action={false} />
      <ListSkeleton rows={8} />
    </div>
  );
}
