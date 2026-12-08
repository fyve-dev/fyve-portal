import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents desactivado a propósito: todo el portal es por usuario (sesión + permisos)
  // y se renderiza en cada request; no hay contenido público que prerenderizar.
  experimental: {
    // habilita forbidden() / unauthorized()
    authInterrupts: true,
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
