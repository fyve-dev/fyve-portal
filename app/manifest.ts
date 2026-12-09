import type { MetadataRoute } from "next";

/** Permite "Agregar a pantalla de inicio" en el iPad y abrir el portal como app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FYVE · Portal de Calidad",
    short_name: "FYVE Calidad",
    description: "Sistema de gestión de calidad de Frutas y Verduras Exclusivas",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f6f6f7",
    theme_color: "#f6f6f7",
    lang: "es-MX",
    icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }],
  };
}
