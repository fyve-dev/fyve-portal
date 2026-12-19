import { Droplets, FlaskConical, PackagePlus, SprayCan, Thermometer, UserCheck, Wrench, type LucideIcon } from "lucide-react";

/**
 * Registros (formatos digitales) por módulo. Cada formulario vive en código bajo
 * /m/<módulo>/<slug>; aquí se declara para que la página del módulo lo muestre.
 */
export type FormDef = {
  slug: string;
  title: string;
  /** Nombre corto (migas de pan, botón de regreso). */
  shortTitle: string;
  /** Códigos FCAL/FMTTO que cubre. */
  codes: string[];
  description: string;
  newLabel: string;
  icon: LucideIcon;
  /** Carpeta del módulo ("4.2"), si el módulo tiene carpetas. */
  section?: string;
};

export const FORMS: Record<string, FormDef[]> = {
  "03": [
    {
      slug: "buenas-practicas",
      title: "Buenas prácticas del personal",
      shortTitle: "Buenas prácticas",
      codes: ["FCAL-02"],
      description: "Chequeo preoperativo diario: aseo, salud, uniforme y EPP de cada trabajador.",
      newLabel: "Nueva revisión",
      icon: UserCheck,
    },
  ],
  "04": [
    {
      slug: "quimicos",
      title: "Despacho de sustancias químicas",
      shortTitle: "Despacho",
      codes: ["FCAL-27"],
      description: "Entradas y salidas de químicos de limpieza, con lo que queda de cada uno.",
      newLabel: "Nuevo movimiento",
      icon: FlaskConical,
      section: "4.2",
    },
  ],
  "05": [
    {
      slug: "entradas",
      title: "Entradas de materia prima",
      shortTitle: "Entradas",
      codes: ["FCAL-04", "FCAL-03"],
      description: "Recepción de producto: venta general y Food Service.",
      newLabel: "Nueva entrada",
      icon: PackagePlus,
    },
  ],
  "06": [
    {
      slug: "temperaturas",
      title: "Temperaturas de cámaras y equipos",
      shortTitle: "Temperaturas",
      codes: ["FCAL-05"],
      description: "Ronda de las 6:00 y 12:00: cámaras frías, refrigeradores y congelador.",
      newLabel: "Nueva ronda",
      icon: Thermometer,
    },
    {
      slug: "cloro",
      title: "Cloro residual y pH en agua",
      shortTitle: "Cloro y pH",
      codes: ["FCAL-07"],
      description: "Revisión diaria del agua con el kit de cloro: ppm de cloro residual y pH.",
      newLabel: "Nueva revisión",
      icon: Droplets,
    },
    {
      slug: "limpieza",
      title: "Checklist de limpieza",
      shortTitle: "Limpieza",
      codes: ["FCAL-14", "FCAL-15", "FCAL-16"],
      description: "Limpieza y sanitización de Venta general, Food Service y Administración.",
      newLabel: "Nuevo checklist",
      icon: SprayCan,
    },
  ],
  "15": [
    {
      slug: "inspeccion-equipos",
      title: "Inspección diaria a equipos",
      shortTitle: "Inspección de equipos",
      codes: ["FMTTO-03"],
      description: "Checklist de equipos: si funcionan bien, o qué falla tienen y qué se hizo.",
      newLabel: "Nueva inspección",
      icon: Wrench,
    },
  ],
};

export const formsForModule = (moduleNumber: string) => FORMS[moduleNumber] ?? [];

export const moduleHasForm = (moduleNumber: string, slug: string) => formsForModule(moduleNumber).some((f) => f.slug === slug);
