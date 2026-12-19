import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { z } from "@/lib/zod-es";
import { UserError, userMessage } from "@/lib/errors";
import { ALLOWED_CONTENT_TYPES, MAX_UPLOAD_BYTES, PRODUCT_PHOTO_PREFIX, PRODUCT_PHOTO_TYPES, MAX_PHOTO_BYTES } from "@/lib/blob";
import { getModulePerms, getSessionUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

const payloadSchema = z.union([
  z.object({ kind: z.literal("product-photo") }),
  z.object({ kind: z.literal("document").optional(), moduleId: z.string().min(1) }),
]);

/** Emite tokens de subida directa (navegador → Blob) solo a usuarios con permiso. */
export async function POST(request: Request) {
  // Sin token el SDK falla con un error genérico en el navegador; dejarlo claro en los logs.
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error("[blob/upload] Falta BLOB_READ_WRITE_TOKEN en este entorno");
    return NextResponse.json({ error: "El almacenamiento de archivos no está configurado" }, { status: 500 });
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const user = await getSessionUser();
        if (!user) throw new UserError("No autenticado");

        const payload = payloadSchema.parse(JSON.parse(clientPayload ?? "{}"));

        // Fotos de productos del catálogo: solo quien gestiona productos, solo imágenes.
        if (payload.kind === "product-photo") {
          if (!user.canManageProducts) throw new UserError("No tienes permiso para cambiar fotos de productos");
          if (!pathname.startsWith(PRODUCT_PHOTO_PREFIX)) throw new UserError("Ruta inválida");
          return {
            allowedContentTypes: PRODUCT_PHOTO_TYPES,
            maximumSizeInBytes: MAX_PHOTO_BYTES,
            addRandomSuffix: true,
            tokenPayload: JSON.stringify({ userId: user.id, kind: "product-photo" }),
          };
        }

        const { moduleId } = payload;
        const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { number: true } });
        if (!mod) throw new UserError("Módulo no encontrado");
        const perms = await getModulePerms(user, moduleId);
        if (!perms?.canUploadDocs) throw new UserError("Sin permiso para subir documentos");
        if (!pathname.startsWith(`docs/${mod.number}/`)) throw new UserError("Ruta inválida");

        return {
          allowedContentTypes: ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: user.id, moduleId }),
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UserError) console.warn("[blob/upload] Subida rechazada:", error.message);
    return NextResponse.json({ error: userMessage(error, "blob/upload") }, { status: 400 });
  }
}
