import { HeaderSkeleton, ListSkeleton } from "@/components/ui/skeletons";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando módulo">
      <HeaderSkeleton back />
      <ListSkeleton toolbar rows={7} />
    </div>
  );
}
