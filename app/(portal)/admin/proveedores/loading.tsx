import { HeaderSkeleton, ListSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando proveedores">
      <HeaderSkeleton back />
      <ListSkeleton rows={8} toolbar />
    </div>
  );
}
