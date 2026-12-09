/** Los 20 módulos (carpetas) del sistema de calidad. Mantener la numeración. */
export const MODULES = [
  { number: "01", name: "Control documental" },
  { number: "02", name: "Administración" },
  { number: "03", name: "Buenas prácticas de manufactura (BPM)" },
  { number: "04", name: "POES y químicos" },
  { number: "05", name: "Almacén (MP y PT)" },
  { number: "06", name: "Inspección de proceso" },
  { number: "07", name: "Producto no conforme (PNC)" },
  { number: "08", name: "Trazabilidad, devoluciones y recall" },
  { number: "09", name: "Manejo de quejas" },
  { number: "10", name: "Acción correctiva" },
  { number: "11", name: "Control de plagas" },
  { number: "12", name: "Análisis (agua, MP, PT)" },
  { number: "13", name: "Manejo de residuos y control de fluidos" },
  { number: "14", name: "Manejo de vidrio y materiales quebradizos" },
  { number: "15", name: "Mantenimiento" },
  { number: "16", name: "Fichas técnicas (MP, PT, equipos)" },
  { number: "17", name: "SGIA (HACCP, VACCP, TACCP)" },
  { number: "18", name: "Innovación y desarrollo" },
  { number: "19", name: "Alérgenos" },
  { number: "20", name: "Manejo de crisis (respuesta ante emergencias)" },
] as const;

/** Nombre visible del módulo, siempre con su número al frente. */
export function moduleLabel(number: string, name: string) {
  return `${number}. ${name}`;
}

export function moduleSlug(number: string, name: string) {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${number}-${base}`;
}
