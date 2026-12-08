/**
 * Configuración de Vercel Blob.
 * El store actual es PÚBLICO (URLs impredecibles, pero accesibles si se filtran).
 * Para pasar a un store privado: crear uno con acceso "private", cambiar BLOB_ACCESS
 * en las env vars a "private" y listo: las descargas ya pasan por /api/files/….
 */
export const BLOB_ACCESS: "public" | "private" = process.env.NEXT_PUBLIC_BLOB_ACCESS === "private" ? "private" : "public";

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

export const ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "image/*",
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
