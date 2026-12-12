import { HeaderSkeleton, ListSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando trabajadores">
      <HeaderSkeleton back />
      <ListSkeleton rows={6} toolbar />
    </div>
  );
}
