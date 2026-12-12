"use client";

import { upload } from "@vercel/blob/client";
import { BLOB_ACCESS, PRODUCT_PHOTO_PREFIX } from "@/lib/blob";
import { ShownError, toShownError } from "@/lib/client-errors";

const MAX_SIDE = 800;

/**
 * Reduce la foto en el navegador (las del iPad pesan 3–5 MB) a ≤ 800 px, en WebP
 * (o JPEG si el navegador no sabe codificar WebP). Safari decodifica HEIC aquí mismo.
 */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new ShownError("No se pudo leer la imagen. Usa una foto JPG o PNG.");
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ShownError("No se pudo procesar la imagen.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const toBlob = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.85));
  const webp = await toBlob("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new ShownError("No se pudo procesar la imagen.");
  return jpeg;
}

/** Sube la foto de un producto directo a Blob. Devuelve la URL para registrarla con setProductPhoto. */
export async function uploadProductPhoto(file: File, productCode: string): Promise<string> {
  const img = await shrink(file);
  const ext = img.type === "image/webp" ? "webp" : "jpg";
  const safeCode = productCode.replace(/[^A-Za-z0-9-]/g, "");
  const blob = await upload(`${PRODUCT_PHOTO_PREFIX}${safeCode}.${ext}`, img, {
    access: BLOB_ACCESS,
    handleUploadUrl: "/api/blob/upload",
    clientPayload: JSON.stringify({ kind: "product-photo" }),
    contentType: img.type,
  }).catch((e) => {
    throw toShownError(e, "No se pudo subir la foto. Intenta de nuevo.");
  });
  return blob.url;
}
