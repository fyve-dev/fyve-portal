"use client";

import { upload } from "@vercel/blob/client";
import { BLOB_ACCESS } from "@/lib/blob";
import { toShownError } from "@/lib/client-errors";

/** Lo único que el servidor acepta del cliente; el resto lo verifica en Blob. */
export type UploadedFile = { url: string; fileName: string };

function safeName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(-120);
}

/** Sube un archivo directo del navegador a Vercel Blob (sin límite de 4.5 MB). */
export async function uploadDocumentFile(
  file: File,
  opts: { moduleId: string; moduleNumber: string; onProgress?: (pct: number) => void },
): Promise<UploadedFile> {
  const blob = await upload(`docs/${opts.moduleNumber}/${safeName(file.name)}`, file, {
    access: BLOB_ACCESS,
    handleUploadUrl: "/api/blob/upload",
    clientPayload: JSON.stringify({ moduleId: opts.moduleId }),
    multipart: file.size > 8 * 1024 * 1024,
    onUploadProgress: (p) => opts.onProgress?.(p.percentage),
  }).catch((e) => {
    throw toShownError(e, "No se pudo subir el archivo. Intenta de nuevo.");
  });
  return { url: blob.url, fileName: file.name };
}
