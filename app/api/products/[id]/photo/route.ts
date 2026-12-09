import { get } from "@vercel/blob";
import { NextResponse } from "next/server";
import { BLOB_ACCESS, PRODUCT_PHOTO_TYPES, baseContentType } from "@/lib/blob";
import { getSessionUser } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

/** Foto de un producto del catálogo. Cualquier usuario con sesión la puede ver. */
export async function GET(_request: Request, ctx: RouteContext<"/api/products/[id]/photo">) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("No autenticado", { status: 401 });

  const { id } = await ctx.params;
  const product = await prisma.product.findUnique({ where: { id }, select: { photoUrl: true } });
  if (!product?.photoUrl) return new NextResponse("Sin foto", { status: 404 });

  if (BLOB_ACCESS === "public") {
    return NextResponse.redirect(product.photoUrl, { headers: { "Cache-Control": "private, max-age=3600" } });
  }

  const blob = await get(product.photoUrl, { access: "private" });
  if (!blob || blob.statusCode !== 200) return new NextResponse("No encontrado", { status: 404 });
  const contentType = baseContentType(blob.blob.contentType);
  if (!PRODUCT_PHOTO_TYPES.includes(contentType)) return new NextResponse("Tipo inválido", { status: 415 });
  return new NextResponse(blob.stream, {
    headers: {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      // La URL lleva ?v=<updatedAt>: si cambia la foto, cambia la URL.
      "Cache-Control": "private, max-age=86400",
    },
  });
}
