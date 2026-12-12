import { HeaderSkeleton, ListSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando revisión">
      <HeaderSkeleton back />
      <ListSkeleton rows={5} />
    </div>
  );
}
