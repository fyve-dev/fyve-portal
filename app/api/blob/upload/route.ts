import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ALLOWED_CONTENT_TYPES, MAX_UPLOAD_BYTES, PRODUCT_PHOTO_PREFIX, PRODUCT_PHOTO_TYPES, MAX_PHOTO_BYTES } from "@/lib/blob";
import { getModulePerms, getSessionUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

const payloadSchema = z.union([
  z.object({ kind: z.literal("product-photo") }),
  z.object({ kind: z.literal("document").optional(), moduleId: z.string().min(1) }),
]);

/** Emite tokens de subida directa (navegador → Blob) solo a usuarios con permiso. */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const user = await getSessionUser();
        if (!user) throw new Error("No autenticado");

        const payload = payloadSchema.parse(JSON.parse(clientPayload ?? "{}"));

        // Fotos de productos del catálogo: solo administradores, solo imágenes.
        if (payload.kind === "product-photo") {
          if (!user.isAdmin) throw new Error("Solo un administrador puede cambiar fotos de productos");
          if (!pathname.startsWith(PRODUCT_PHOTO_PREFIX)) throw new Error("Ruta inválida");
          return {
            allowedContentTypes: PRODUCT_PHOTO_TYPES,
            maximumSizeInBytes: MAX_PHOTO_BYTES,
            addRandomSuffix: true,
            tokenPayload: JSON.stringify({ userId: user.id, kind: "product-photo" }),
          };
        }

        const { moduleId } = payload;
        const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { number: true } });
        if (!mod) throw new Error("Módulo no encontrado");
        const perms = await getModulePerms(user, moduleId);
        if (!perms?.canUploadDocs) throw new Error("Sin permiso para subir documentos");
        if (!pathname.startsWith(`docs/${mod.number}/`)) throw new Error("Ruta inválida");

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
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
