import Image from "next/image";
import { productPhotoSrc } from "@/lib/blob";
import { cn } from "@/lib/utils";

export type ThumbProduct = { id: string; code: string; name: string; photoUrl: string | null; updatedAt?: string };

/** Tonos suaves para productos sin foto: el mismo producto siempre tiene el mismo color. */
const TONES = [
  "bg-brand-50 text-brand-700",
  "bg-amber-50 text-amber-700",
  "bg-sky-50 text-sky-700",
  "bg-rose-50 text-rose-700",
  "bg-violet-50 text-violet-700",
  "bg-orange-50 text-orange-700",
  "bg-teal-50 text-teal-700",
];

function tone(code: string) {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/** Foto del producto o, si no tiene, su inicial en un cuadro de color. Llena el contenedor. */
export function ProductThumb({ product, className, sizes = "160px" }: { product: ThumbProduct; className?: string; sizes?: string }) {
  const src = productPhotoSrc(product);
  return (
    <div className={cn("relative overflow-hidden rounded-xl", !src && tone(product.code), className)}>
      {src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          className="object-cover"
          // Store privado: la foto pasa por /api/products/… (con sesión), no por el optimizador.
          unoptimized={src.startsWith("/")}
        />
      ) : (
        <span aria-hidden className="absolute inset-0 grid place-items-center text-[1.75em] font-semibold">
          {product.name.trim()[0]?.toUpperCase() ?? "?"}
        </span>
      )}
    </div>
  );
}
