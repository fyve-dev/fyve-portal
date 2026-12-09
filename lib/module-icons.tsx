import {
  Bug,
  Building2,
  CircleCheckBig,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Folder,
  GlassWater,
  HandHeart,
  Lightbulb,
  MessageSquareWarning,
  OctagonAlert,
  Route,
  ShieldCheck,
  Siren,
  SprayCan,
  Trash2,
  Warehouse,
  WheatOff,
  Wrench,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import { createElement } from "react";

/** Icono grande por módulo (iPad: se reconoce antes que el texto). Clave = número "01".."20". */
const ICONS: Record<string, LucideIcon> = {
  "01": FileText,
  "02": Building2,
  "03": HandHeart,
  "04": SprayCan,
  "05": Warehouse,
  "06": ClipboardCheck,
  "07": OctagonAlert,
  "08": Route,
  "09": MessageSquareWarning,
  "10": CircleCheckBig,
  "11": Bug,
  "12": FlaskConical,
  "13": Trash2,
  "14": GlassWater,
  "15": Wrench,
  "16": FileSpreadsheet,
  "17": ShieldCheck,
  "18": Lightbulb,
  "19": WheatOff,
  "20": Siren,
};

/** `<ModuleIcon number="05" className="size-6" />` */
export function ModuleIcon({ number, ...props }: LucideProps & { number: string }) {
  return createElement(ICONS[number] ?? Folder, { "aria-hidden": true, ...props });
}
