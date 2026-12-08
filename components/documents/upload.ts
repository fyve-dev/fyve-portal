"use client";

import { upload } from "@vercel/blob/client";
import { BLOB_ACCESS } from "@/lib/blob";

export type UploadedFile = {
  url: string;
  pathname: string;
  fileName: string;
  size: number;
  mimeType: string;
};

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
  });
  return {
    url: blob.url,
    pathname: blob.pathname,
    fileName: file.name,
    size: file.size,
    mimeType: file.type || blob.contentType || "application/octet-stream",
  };
}
