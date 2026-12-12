/** Validación compartida de catálogos (productos y proveedores). Sin dependencias de servidor. */
import { z } from "./zod-es";

export const CODE_RE = /^[A-Za-z0-9-]{1,16}$/;

/** Espacios repetidos fuera, recortado. */
export const cleanText = (s: string) => s.replace(/\s+/g, " ").trim();

const code = z
  .string()
  .transform(cleanText)
  .pipe(z.string().regex(CODE_RE, "Código: 1 a 16 letras, números o guiones"))
  .transform((s) => s.toUpperCase());

const name = z
  .string()
  .transform(cleanText)
  .pipe(z.string().min(2, "Escribe el nombre").max(120, "Máximo 120 caracteres"));

const opt = (max: number) =>
  z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(max, `Máximo ${max} caracteres`))
    .transform((s) => s || null);

export const productSchema = z.object({ code, name });

export const supplierSchema = z.object({
  code,
  name: z
    .string()
    .transform(cleanText)
    .pipe(z.string().min(2, "Escribe el nombre").max(160, "Máximo 160 caracteres")),
  legalName: opt(160).optional(),
  rfc: opt(13).transform((s) => s?.toUpperCase() ?? null),
  curp: opt(18).transform((s) => s?.toUpperCase() ?? null),
  contactName: opt(120),
  phone: opt(60),
  mobile: opt(30),
  email: opt(120).refine((s) => !s || z.email().safeParse(s).success, "Correo inválido"),
  street: opt(160),
  extNumber: opt(20),
  intNumber: opt(20),
  neighborhood: opt(120),
  city: opt(120),
  state: opt(80),
  postalCode: opt(10),
  country: opt(60),
  notes: opt(1000),
});

export type SupplierFields = z.output<typeof supplierSchema>;
export const SUPPLIER_OPTIONAL_FIELDS = [
  "legalName",
  "rfc",
  "curp",
  "contactName",
  "phone",
  "mobile",
  "email",
  "street",
  "extNumber",
  "intNumber",
  "neighborhood",
  "city",
  "state",
  "postalCode",
  "country",
  "notes",
] as const satisfies readonly (keyof SupplierFields)[];

export const SUPPLIER_FIELDS = ["code", "name", ...SUPPLIER_OPTIONAL_FIELDS] as const;

/** Copia solo las claves indicadas (tipado). */
export function pick<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) out[k] = obj[k];
  return out;
}
