/**
 * Configuración de Vercel Blob.
 * El store actual es PÚBLICO (URLs impredecibles, pero accesibles si se filtran).
 * Para pasar a un store privado: crear uno con acceso "private", cambiar BLOB_ACCESS
 * en las env vars a "private" y listo: las descargas ya pasan por /api/files/….
 */
export const BLOB_ACCESS: "public" | "private" = process.env.NEXT_PUBLIC_BLOB_ACCESS === "private" ? "private" : "public";

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

/** Tipos permitidos. Lista explícita: nada de image/* (incluiría SVG) ni HTML. */
export const ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/heic",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "application/zip",
];

/** Verifica que una URL apunte a nuestro store (evita registrar URLs arbitrarias). */
export function isOwnBlobUrl(url: string) {
  const storeId = process.env.BLOB_STORE_ID?.replace(/^store_/, "").toLowerCase();
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    if (!u.hostname.endsWith(".blob.vercel-storage.com")) return false;
    return storeId ? u.hostname.startsWith(storeId + ".") : true;
  } catch {
    return false;
  }
}

/**
 * Tipos que se pueden mostrar en el navegador ("Abrir") sin riesgo de ejecutar scripts.
 * Todo lo demás se fuerza a descarga.
 */
export const INLINE_SAFE_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif"]);

/** Normaliza "application/pdf; charset=…" → "application/pdf". */
export const baseContentType = (ct: string | null | undefined) => (ct ?? "").split(";")[0].trim().toLowerCase();

export const isAllowedContentType = (ct: string) => ALLOWED_CONTENT_TYPES.includes(baseContentType(ct));

/** Fotos de productos del catálogo (las sube quien gestiona productos; se reducen en el navegador). */
export const PRODUCT_PHOTO_PREFIX = "catalog/products/";
export const PRODUCT_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

/** URL para mostrar la foto de un producto: directa si el store es público; si no, por el servidor. */
export function productPhotoSrc(p: { id: string; photoUrl: string | null; updatedAt?: string | Date }) {
  if (!p.photoUrl) return null;
  if (BLOB_ACCESS === "public") return p.photoUrl;
  const v = p.updatedAt ? new Date(p.updatedAt).getTime() : 0;
  return `/api/products/${p.id}/photo?v=${v}`;
}
