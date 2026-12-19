import { Building2, Store, UtensilsCrossed, type LucideProps } from "lucide-react";
import type { DepartmentKey } from "@/lib/cleaning";

const ICONS = { VENTA_GENERAL: Store, FOOD_SERVICE: UtensilsCrossed, ADMINISTRACION: Building2 } as const;

export function DepartmentIcon({ department, ...props }: { department: DepartmentKey } & LucideProps) {
  const Icon = ICONS[department];
  return <Icon {...props} />;
}
