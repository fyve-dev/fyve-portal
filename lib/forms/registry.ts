/**
 * Registros (formatos digitales) por módulo. Cada formulario vive en código bajo
 * /m/<módulo>/<slug>; aquí se declara para que la página del módulo lo muestre.
 */
export type FormDef = {
  slug: string;
  title: string;
  /** Códigos FCAL/FMTTO que cubre. */
  codes: string[];
  description: string;
  newLabel: string;
};

export const FORMS: Record<string, FormDef[]> = {
  "05": [
    {
      slug: "entradas",
      title: "Entradas de materia prima",
      codes: ["FCAL-04", "FCAL-03"],
      description: "Recepción de producto: venta general y Food Service.",
      newLabel: "Nueva entrada",
    },
  ],
};

export const formsForModule = (moduleNumber: string) => FORMS[moduleNumber] ?? [];

export const moduleHasForm = (moduleNumber: string, slug: string) => formsForModule(moduleNumber).some((f) => f.slug === slug);
