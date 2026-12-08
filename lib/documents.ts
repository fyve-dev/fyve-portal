import type { DocumentStatus, DocumentType } from "@prisma/client";

export const DOCUMENT_TYPES: { value: DocumentType; label: string }[] = [
  { value: "MANUAL", label: "Manual" },
  { value: "PROCEDIMIENTO", label: "Procedimiento" },
  { value: "FICHA_TECNICA", label: "Ficha técnica" },
  { value: "LISTA", label: "Lista / matriz" },
  { value: "FORMATO", label: "Formato" },
  { value: "REGISTRO", label: "Registro" },
  { value: "OTRO", label: "Otro" },
];

export const DOCUMENT_STATUSES: { value: DocumentStatus; label: string; tone: "green" | "amber" | "neutral" }[] = [
  { value: "VIGENTE", label: "Vigente", tone: "green" },
  { value: "EN_REVISION", label: "En revisión", tone: "amber" },
  { value: "OBSOLETO", label: "Obsoleto", tone: "neutral" },
];

export const typeLabel = (t: DocumentType) => DOCUMENT_TYPES.find((x) => x.value === t)?.label ?? t;
export const statusMeta = (s: DocumentStatus) => DOCUMENT_STATUSES.find((x) => x.value === s)!;

/**
 * Sugiere código, título y tipo a partir del nombre de archivo.
 * "FCAL-03 RECEPCION DE MATERIA PRIMA (FOOD SERVICE).pdf" → { code: "FCAL-03", title: "Recepcion de materia prima (food service)" }
 */
export function guessFromFileName(fileName: string): { code: string; title: string; type: DocumentType } {
  const base = fileName.replace(/\.[a-z0-9]+$/i, "").replace(/[_]+/g, " ").trim();
  const m = base.match(/^([A-Z]{1,8}(?:-[A-Z]+)?-?\d{1,3}(?:[.,]\d+)*)\s*[-–_. ]\s*(.+)$/i);
  const code = m ? m[1].toUpperCase() : "";
  let title = (m ? m[2] : base).trim();
  if (title === title.toUpperCase()) title = title.charAt(0) + title.slice(1).toLowerCase();

  const upper = code.toUpperCase();
  const lower = title.toLowerCase();
  let type: DocumentType = "OTRO";
  if (upper.startsWith("PCAL") || lower.startsWith("procedimiento")) type = "PROCEDIMIENTO";
  else if (lower.startsWith("manual")) type = "MANUAL";
  else if (upper.startsWith("FT") || lower.includes("ficha")) type = "FICHA_TECNICA";
  else if (lower.startsWith("lista") || lower.startsWith("listado") || lower.startsWith("matriz")) type = "LISTA";
  else if (upper.startsWith("FCAL") || upper.startsWith("FMTTO")) type = "FORMATO";
  return { code, title, type };
}
